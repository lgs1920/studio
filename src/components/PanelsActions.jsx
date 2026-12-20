/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: PanelsActions.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-03-08
 * Last modified: 2026-12-20
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import { ThemeSelector }    from '@Components/ThemeSelector'
import { WaButton, WaIcon } from '@awesome.me/webawesome/dist/react'

/**
 * Panel Actions component
 * @returns {JSX.Element}
 */
const PanelActions = ({stackedPanel = false, onBack = null, children}) => {
    const backButtonProps = onBack ? {onClick: onBack} : {'data-drawer': 'close'}

    return (
        <div slot={'header-actions'}>
            {children}
            <ThemeSelector/>
            {stackedPanel &&
                <WaButton
                    size="s"
                    variant="brand"
                    appearance="plain"
                    {...backButtonProps}
                >
                    <WaIcon slot="start" name="chevrons-left" variant="regular"/>{'Back'}
                </WaButton>
            }
        </div>
    )
}

export default PanelActions
