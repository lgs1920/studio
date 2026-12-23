/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: replay-expert-preview-backdrop.test.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-13
 * Last modified: 2026-12-23
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {cleanup, render} from '@testing-library/react'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {afterEach, describe, expect, it} from 'vitest'
import {ReplayExpertPreviewBackdrop} from '@Components/JourneyReplay/ReplayExpertPreviewBackdrop'

const editorStyles = readFileSync(resolve('src/components/JourneyReplay/ReplayExpertEditor.css'), 'utf8')
const preparationHeaderStyles = readFileSync(resolve('src/components/JourneyReplay/ReplayVideoPreparationHeader.css'), 'utf8')
const themeStyles = readFileSync(resolve('src/assets/css/themes/webawesome/wa-theme-lgs1920-base.css'), 'utf8')

describe('Replay Expert preview backdrop', () => {
    afterEach(() => {
        cleanup()
    })

    it('renders the solid preparation surface without a captured map canvas', () => {
        const {container} = render(<ReplayExpertPreviewBackdrop/>)

        expect(container.querySelector('.replay-expert-editor__frame-backdrop')).not.toBeNull()
        expect(container.querySelector('canvas')).toBeNull()
    })

    it('uses the preparation header surface below the editor shell', () => {
        const backdropStyles = editorStyles.match(/& \.replay-expert-editor__frame-backdrop\s*\{([^}]*)\}/)?.[1] ?? ''
        const viewerFrameStyles = editorStyles.match(/& \.replay-expert-editor__viewer-frame\s*\{([^}]*)\}/)?.[1] ?? ''
        const normalizedEditorStyles = editorStyles.replace(/\s+/g, ' ')

        expect(backdropStyles).toContain('z-index: 0;')
        expect(backdropStyles).toContain('background-color: var(--wa-color-surface-raised);')
        expect(editorStyles).toContain('z-index: var(--replay-expert-editor-shell-zindex);')
        expect(preparationHeaderStyles).toContain('z-index: 1;')
        expect(preparationHeaderStyles).toContain('background: var(--wa-color-surface-raised);')
        expect(viewerFrameStyles).toContain('position: fixed;')
        expect(viewerFrameStyles).toContain('z-index: calc(var(--replay-expert-preview-crop-zindex) + 1);')
        expect(viewerFrameStyles).toContain('display: none;')
        expect(normalizedEditorStyles.match(/background-color: var\(--lgs-panel-bevel-edge-color\);/g)).toHaveLength(4)
        expect(themeStyles).toContain('--lgs-panel-bevel-edge-color: #6a6f7a;')
        expect(themeStyles).toContain('--lgs-panel-bevel-edge-color: #202837;')
    })
})
