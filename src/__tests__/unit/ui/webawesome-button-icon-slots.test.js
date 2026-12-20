/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: webawesome-button-icon-slots.test.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-20
 * Last modified: 2026-12-20
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {readdirSync, readFileSync} from 'node:fs'
import {relative, resolve} from 'node:path'
import * as ts from 'typescript'
import {describe, expect, it} from 'vitest'

const COMPONENT_SOURCE_ROOT = resolve('src/components')

/**
 * Collect JavaScript and JSX source file paths below a directory.
 *
 * @param {string} directory - Directory to search.
 * @returns {string[]} Source paths found under the directory.
 */
const collectSourcePaths = directory => readdirSync(directory, {withFileTypes: true}).flatMap(entry => {
    const entryPath = resolve(directory, entry.name)
    if (entry.isDirectory()) {
        return collectSourcePaths(entryPath)
    }

    return entry.isFile() && /\.(?:jsx?|tsx?)$/.test(entry.name) ? [entryPath] : []
})

/**
 * Return the tag name from a JSX opening or self-closing element.
 *
 * @param {import('typescript').JsxOpeningElement | import('typescript').JsxSelfClosingElement} element - JSX element opening tag.
 * @returns {string} JSX tag name.
 */
const getTagName = element => element.tagName.getText()

/**
 * Determine whether a JSX element is a Web Awesome icon.
 *
 * @param {import('typescript').Node} node - JSX node to inspect.
 * @returns {boolean} Whether the node renders a Web Awesome icon.
 */
const isWaIcon = node => {
    if (ts.isJsxElement(node)) {
        return ['WaIcon', 'wa-icon'].includes(getTagName(node.openingElement))
    }

    return ts.isJsxSelfClosingElement(node) && ['WaIcon', 'wa-icon'].includes(getTagName(node))
}

/**
 * Detect visible label content in a JSX child or child expression.
 *
 * @param {import('typescript').Node} node - JSX child to inspect.
 * @returns {boolean} Whether the child can render label content.
 */
const hasVisibleLabel = node => {
    if (ts.isJsxText(node)) {
        return node.text.trim().length > 0
    }

    if (ts.isJsxElement(node)) {
        return !isWaIcon(node) && node.children.some(hasVisibleLabel)
    }

    if (ts.isJsxSelfClosingElement(node)) {
        return !isWaIcon(node)
    }

    if (ts.isJsxFragment(node)) {
        return node.children.some(hasVisibleLabel)
    }

    if (ts.isJsxExpression(node)) {
        return node.expression ? hasVisibleExpression(node.expression) : false
    }

    return false
}

/**
 * Detect visible content that can be produced by a JSX expression.
 *
 * @param {import('typescript').Expression} expression - JSX child expression.
 * @returns {boolean} Whether the expression can render label content.
 */
const hasVisibleExpression = expression => {
    if (
        expression.kind === ts.SyntaxKind.FalseKeyword
        || expression.kind === ts.SyntaxKind.TrueKeyword
        || expression.kind === ts.SyntaxKind.NullKeyword
        || (ts.isIdentifier(expression) && expression.text === 'undefined')
    ) {
        return false
    }

    if (ts.isStringLiteralLike(expression)) {
        return expression.text.trim().length > 0
    }

    if (ts.isJsxElement(expression) || ts.isJsxFragment(expression)) {
        return hasVisibleLabel(expression)
    }

    if (ts.isParenthesizedExpression(expression)) {
        return hasVisibleExpression(expression.expression)
    }

    if (ts.isConditionalExpression(expression)) {
        return hasVisibleExpression(expression.whenTrue) || hasVisibleExpression(expression.whenFalse)
    }

    if (ts.isBinaryExpression(expression)) {
        if (expression.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) {
            return hasVisibleExpression(expression.right)
        }

        if (
            expression.operatorToken.kind === ts.SyntaxKind.BarBarToken
            || expression.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken
        ) {
            return hasVisibleExpression(expression.left) || hasVisibleExpression(expression.right)
        }
    }

    if (ts.isArrayLiteralExpression(expression)) {
        return expression.elements.some(hasVisibleExpression)
    }

    return true
}

/**
 * Find Web Awesome icons nested in JSX children.
 *
 * @param {import('typescript').Node} node - JSX child subtree to search.
 * @param {import('typescript').Node[]} icons - Collected icon nodes.
 */
const collectIcons = (node, icons) => {
    if (isWaIcon(node)) {
        icons.push(node)
        return
    }

    ts.forEachChild(node, child => collectIcons(child, icons))
}

/**
 * Find labeled Web Awesome buttons that contain icons without a valid slot.
 *
 * @param {import('typescript').Node} node - Source tree node to inspect.
 * @param {import('typescript').SourceFile} sourceFile - Parsed component source.
 * @param {string} sourcePath - Component source path used in diagnostics.
 * @param {string[]} violations - Collected source locations with invalid slots.
 */
const collectButtonSlotViolations = (node, sourceFile, sourcePath, violations) => {
    if (ts.isJsxElement(node) && ['WaButton', 'wa-button'].includes(getTagName(node.openingElement))) {
        const icons = []
        node.children.forEach(child => collectIcons(child, icons))

        if (icons.length && node.children.some(hasVisibleLabel)) {
            for (const icon of icons) {
                const openingElement = ts.isJsxElement(icon) ? icon.openingElement : icon
                const slot = openingElement.attributes.properties.find(attribute => (
                    ts.isJsxAttribute(attribute) && attribute.name.getText() === 'slot'
                ))
                const staticSlot = slot?.initializer && ts.isStringLiteral(slot.initializer)
                    ? slot.initializer.text
                    : null
                const hasDynamicSlot = slot?.initializer && ts.isJsxExpression(slot.initializer)

                if (!slot || (!hasDynamicSlot && !['start', 'end'].includes(staticSlot))) {
                    const line = sourceFile.getLineAndCharacterOfPosition(icon.getStart(sourceFile)).line + 1
                    violations.push(`${relative(process.cwd(), sourcePath)}:${line}`)
                }
            }
        }
    }

    ts.forEachChild(node, child => collectButtonSlotViolations(child, sourceFile, sourcePath, violations))
}

describe('Web Awesome button icon slots', () => {
    it('assigns a start or end slot to every icon displayed beside a button label', () => {
        const violations = []

        for (const sourcePath of collectSourcePaths(COMPONENT_SOURCE_ROOT)) {
            const content = readFileSync(sourcePath, 'utf8')
            const sourceFile = ts.createSourceFile(sourcePath, content, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
            collectButtonSlotViolations(sourceFile, sourceFile, sourcePath, violations)
        }

        expect(violations).toEqual([])
    })
})
