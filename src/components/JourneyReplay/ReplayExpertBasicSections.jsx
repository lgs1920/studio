/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: ReplayExpertBasicSections.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-14
 * Last modified: 2026-12-14
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {BasicReplaySamplingSettings} from '@Components/MainUI/video/toolbox/BasicReplaySamplingSettings'

/** Render Basic Replay's sampling preference inside the Expert workspace. */
export const ReplayExpertSamplingSettings = () => (
    <section className="replay-expert-basic-section" aria-label="Relay Sampling">
        <h4>{'Relay Sampling'}</h4>
        <BasicReplaySamplingSettings applyToActiveReplay={false}/>
    </section>
)
