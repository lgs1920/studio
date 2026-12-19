/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: WelcomeHeroControls.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-08-13
 * Last modified: 2026-12-19
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import { ThemeSelector }                                    from '@Components/ThemeSelector'

/**
 * Renders the welcome hero brand/season controls.
 *
 * @returns {JSX.Element} Hero controls.
 */
export const WelcomeHeroControls = () => {
    return (
        <div className="welcome-hero-controls" aria-label="Welcome hero controls">
            <ThemeSelector paletteOnly/>
        </div>
    )
}
