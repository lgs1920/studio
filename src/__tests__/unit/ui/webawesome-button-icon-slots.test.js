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
import {parse} from '@babel/parser'
import {describe, expect, it} from 'vitest'

const COMPONENT_SOURCE_ROOT = resolve('src/components')
const BUTTON_TAG_NAMES = new Set(['WaButton', 'wa-button'])
const ICON_TAG_NAMES = new Set(['WaIcon', 'wa-icon'])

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
 * Return the tag name from a JSX opening element.
 *
 * @param {import('@babel/parser').ParseResult['program']['body'][number]} element - JSX opening element.
 * @returns {string} JSX tag name.
 */
const getJsxTagName = element => {
    const name = element.name
    if (name.type === 'JSXIdentifier') {
        return name.name
    }

    return ''
}

/**
 * Determine whether a JSX element is a Web Awesome icon.
 *
 * @param {import('@babel/parser').ParseResult['program']['body'][number]} node - JSX node to inspect.
 * @returns {boolean} Whether the node renders a Web Awesome icon.
 */
const isWaIcon = node => node.type === 'JSXElement' && ICON_TAG_NAMES.has(getJsxTagName(node.openingElement))

/**
 * Determine whether a JSX element is a Web Awesome button.
 *
 * @param {import('@babel/parser').ParseResult['program']['body'][number]} node - JSX node to inspect.
 * @returns {boolean} Whether the node renders a Web Awesome button.
 */
const isWaButton = node => node.type === 'JSXElement' && BUTTON_TAG_NAMES.has(getJsxTagName(node.openingElement))

/**
 * Detect visible content that can be produced by a JSX expression.
 *
 * @param {import('@babel/parser').ParseResult['program']['body'][number]} expression - JSX child expression.
 * @returns {boolean} Whether the expression can render label content.
 */
const expressionHasVisibleLabel = expression => {
    if (expression.type === 'BooleanLiteral' || expression.type === 'NullLiteral') {
        return false
    }

    if (expression.type === 'Identifier' && expression.name === 'undefined') {
        return false
    }

    if (expression.type === 'StringLiteral') {
        return expression.value.trim().length > 0
    }

    if (expression.type === 'JSXElement' || expression.type === 'JSXFragment') {
        return hasVisibleLabel(expression)
    }

    if (expression.type === 'ConditionalExpression') {
        return expressionHasVisibleLabel(expression.consequent) || expressionHasVisibleLabel(expression.alternate)
    }

    if (expression.type === 'LogicalExpression') {
        if (expression.operator === '&&') {
            return expressionHasVisibleLabel(expression.right)
        }

        return expressionHasVisibleLabel(expression.left) || expressionHasVisibleLabel(expression.right)
    }

    if (expression.type === 'ArrayExpression') {
        return expression.elements.some(element => element && expressionHasVisibleLabel(element))
    }

    return true
}

/**
 * Detect visible label content in a JSX child or child expression.
 *
 * @param {import('@babel/parser').ParseResult['program']['body'][number]} node - JSX child to inspect.
 * @returns {boolean} Whether the child can render label content.
 */
const hasVisibleLabel = node => {
    if (node.type === 'JSXText') {
        return node.value.trim().length > 0
    }

    if (node.type === 'JSXElement') {
        return !isWaIcon(node) && node.children.some(hasVisibleLabel)
    }

    if (node.type === 'JSXFragment') {
        return node.children.some(hasVisibleLabel)
    }

    if (node.type === 'JSXExpressionContainer') {
        return expressionHasVisibleLabel(node.expression)
    }

    return false
}

/**
 * Find Web Awesome icons nested in JSX children.
 *
 * @param {import('@babel/parser').ParseResult['program']['body'][number]} node - JSX child subtree to search.
 * @param {import('@babel/parser').ParseResult['program']['body'][number][]} icons - Collected icon nodes.
 */
const collectIcons = (node, icons) => {
    if (!node || typeof node !== 'object') {
        return
    }

    if (isWaIcon(node)) {
        icons.push(node)
        return
    }

    if (node.type === 'JSXElement' || node.type === 'JSXFragment') {
        node.children.forEach(child => collectIcons(child, icons))
        return
    }

    if (node.type === 'JSXExpressionContainer') {
        collectIcons(node.expression, icons)
        return
    }

    for (const value of Object.values(node)) {
        if (Array.isArray(value)) {
            value.forEach(child => collectIcons(child, icons))
        } else if (value && typeof value === 'object' && typeof value.type === 'string') {
            collectIcons(value, icons)
        }
    }
}

/**
 * Check whether a Web Awesome icon declares a valid button slot.
 *
 * @param {import('@babel/parser').ParseResult['program']['body'][number]} icon - Web Awesome icon node.
 * @returns {boolean} Whether the icon has a valid start or end slot.
 */
const hasValidSlot = icon => {
    const slot = icon.openingElement.attributes.find(attribute => (
        attribute.type === 'JSXAttribute' && attribute.name.name === 'slot'
    ))

    if (!slot?.value) {
        return false
    }

    if (slot.value.type === 'StringLiteral') {
        return ['start', 'end'].includes(slot.value.value)
    }

    return slot.value.type === 'JSXExpressionContainer' && slot.value.expression.type !== 'JSXEmptyExpression'
}

/**
 * Find labeled Web Awesome buttons that contain icons without a valid slot.
 *
 * @param {import('@babel/parser').ParseResult['program']['body'][number]} node - Source tree node to inspect.
 * @param {string} sourcePath - Component source path used in diagnostics.
 * @param {string[]} violations - Collected source locations with invalid slots.
 */
const collectButtonSlotViolations = (node, sourcePath, violations) => {
    if (!node || typeof node !== 'object') {
        return
    }

    if (isWaButton(node)) {
        const icons = []
        node.children.forEach(child => collectIcons(child, icons))

        if (icons.length && node.children.some(hasVisibleLabel)) {
            for (const icon of icons) {
                if (!hasValidSlot(icon)) {
                    violations.push(`${relative(process.cwd(), sourcePath)}:${icon.loc.start.line}`)
                }
            }
        }
    }

    for (const value of Object.values(node)) {
        if (Array.isArray(value)) {
            value.forEach(child => collectButtonSlotViolations(child, sourcePath, violations))
        } else if (value && typeof value === 'object' && typeof value.type === 'string') {
            collectButtonSlotViolations(value, sourcePath, violations)
        }
    }
}

describe('Web Awesome button icon slots', () => {
    it('assigns a start or end slot to every icon displayed beside a button label', () => {
        const violations = []

        for (const sourcePath of collectSourcePaths(COMPONENT_SOURCE_ROOT)) {
            const content = readFileSync(sourcePath, 'utf8')
            const ast = parse(content, {sourceType: 'unambiguous', plugins: ['jsx', 'typescript']})
            collectButtonSlotViolations(ast, sourcePath, violations)
        }

        expect(violations).toEqual([])
    })
})
