/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: replay-video-preparation-header.test.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-22
 * Last modified: 2026-12-23
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {describe, expect, it} from 'vitest'

const headerStyles = readFileSync(resolve('src/components/JourneyReplay/ReplayVideoPreparationHeader.css'), 'utf8')
const mainUiStyles = readFileSync(resolve('src/components/MainUI/style.css'), 'utf8')

describe('Replay video preparation header layout', () => {
    it('centers the summary between content-sized side groups', () => {
        const desktopStyles = headerStyles.split('@container replay-video-preparation-header (max-width: 1440px)')[0]
        const summaryStyles = desktopStyles.match(/\.replay-video-preparation-header__summary\s*\{([^}]*)\}/)?.[1] ?? ''

        expect(desktopStyles).toMatch(/grid-template-columns:\s*max-content\s+minmax\(0,\s*1fr\)\s+max-content;/)
        expect(summaryStyles).toMatch(/justify-self:\s*center;/)
    })

    it('keeps the compact summary centered on narrow banners', () => {
        const narrowStyles = headerStyles.split('@container replay-video-preparation-header (max-width: 620px)')[1] ?? ''
        const summaryStyles = narrowStyles.match(/& \.replay-video-preparation-header__summary\s*\{([^}]*)\}/)?.[1] ?? ''

        expect(narrowStyles).toMatch(/grid-template-columns:\s*minmax\(0,\s*1fr\)\s+auto;/)
        expect(summaryStyles).toMatch(/grid-row:\s*2;/)
        expect(summaryStyles).toMatch(/justify-content:\s*center;/)
    })

    it('keeps Basic Replay crop handles above the mask and below application panels', () => {
        expect(headerStyles).toMatch(/\.lgs-basic-replay-preparation-cropper-surface\s*\{[^}]*z-index:\s*calc\(var\(--lgs-video-widgets-zindex\)\s*\+\s*1\);/)
        expect(headerStyles).toMatch(/body\.lgs-basic-replay-preparation-preview-active\s*\{[\s\S]*?& \.lgs-widget-control-box\.crop-moveable-on-map\s*\{[^}]*z-index:\s*var\(--lgs-ui-layer-zindex\)\s*!important;/)
        expect(mainUiStyles).toMatch(/#lgs-main-ui, #poi-list\s*\{[^}]*z-index:\s*9999;/)
    })

})
