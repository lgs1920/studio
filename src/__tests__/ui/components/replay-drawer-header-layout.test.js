/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: replay-drawer-header-layout.test.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-22
 * Last modified: 2026-12-22
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {describe, expect, it} from 'vitest'

const basicHeaderStyles = readFileSync(resolve('src/components/JourneyReplay/ReplayVideoPreparationHeader.css'), 'utf8')
const expertEditorStyles = readFileSync(resolve('src/components/JourneyReplay/ReplayExpertEditor.css'), 'utf8')

describe('Replay drawer clearance from preparation headers', () => {
    it('reserves the Basic header at either edge on desktop and narrow screens', () => {
        expect(basicHeaderStyles).toMatch(/#lgs1920-container\.lgs-basic-replay-preparation-active:not\(\.lgs-basic-replay-preparation-header-bottom\)\s*\{[^}]*--top:\s*calc\([^;]*\+\s*3rem\);/)
        expect(basicHeaderStyles).toMatch(/#lgs1920-container\.lgs-basic-replay-preparation-active\.lgs-basic-replay-preparation-header-bottom\s*\{[^}]*--bottom:\s*calc\([^;]*\+\s*3rem\);/)
        expect(basicHeaderStyles).toMatch(/@media \(max-width:\s*620px\)[\s\S]*?#lgs1920-container\.lgs-basic-replay-preparation-active:not\(\.lgs-basic-replay-preparation-header-bottom\)\s*\{[^}]*--top:\s*calc\([^;]*\+\s*5\.5rem\);/)
        expect(basicHeaderStyles).toMatch(/@media \(max-width:\s*620px\)[\s\S]*?#lgs1920-container\.lgs-basic-replay-preparation-active\.lgs-basic-replay-preparation-header-bottom\s*\{[^}]*--bottom:\s*calc\([^;]*\+\s*5\.5rem\);/)
    })

    it('reserves the Expert header at either edge, including fullscreen and narrow layouts', () => {
        expect(expertEditorStyles).toMatch(/\.lgs-replay-expert-editor-active:not\(\.lgs-replay-expert-editor-header-bottom\) #drawer-root\s*\{[^}]*--top:\s*3rem;/)
        expect(expertEditorStyles).toMatch(/\.lgs-replay-expert-editor-active\.lgs-replay-expert-editor-header-bottom #drawer-root\s*\{[^}]*--bottom:\s*3rem;/)
        expect(expertEditorStyles).toMatch(/\.lgs-replay-expert-editor-active\.lgs-replay-expert-editor-fullscreen:not\(\.lgs-replay-expert-editor-header-bottom\) #drawer-root\s*\{[^}]*--top:\s*5rem;/)
        expect(expertEditorStyles).toMatch(/\.lgs-replay-expert-editor-active\.lgs-replay-expert-editor-fullscreen\.lgs-replay-expert-editor-header-bottom #drawer-root\s*\{[^}]*--bottom:\s*5rem;/)
        expect(expertEditorStyles).toMatch(/@media \(max-width:\s*620px\)[\s\S]*?\.lgs-replay-expert-editor-active:not\(\.lgs-replay-expert-editor-header-bottom\) #drawer-root\s*\{[^}]*--top:\s*5\.5rem;/)
        expect(expertEditorStyles).toMatch(/@media \(max-width:\s*620px\)[\s\S]*?\.lgs-replay-expert-editor-active\.lgs-replay-expert-editor-header-bottom #drawer-root\s*\{[^}]*--bottom:\s*5\.5rem;/)
    })
})
