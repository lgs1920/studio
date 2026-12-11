/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: ViewerPlatformLabel.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-11
 * Last modified: 2026-12-11
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {platforms} from '@Core/constants'
import {useEffect, useMemo} from 'react'
import {proxy, useSnapshot} from 'valtio'
import '@awesome.me/webawesome/dist/styles/utilities/text.css'

/** Render the viewer's platform and version, with Git branch metadata in development. */
export const ViewerPlatformLabel = ({platform, version}) => {
    const $label = useMemo(() => proxy({branch: ''}), [])
    const {branch} = useSnapshot($label)

    useEffect(() => {
        if (platform !== platforms.DEV) {
            return
        }

        const controller = new AbortController()
        $label.branch = ''

        fetch(`${import.meta.env.BASE_URL}branch.json`, {cache: 'no-store', signal: controller.signal})
            .then(response => response.ok ? response.json() : null)
            .then(metadata => {
                if (!controller.signal.aborted && typeof metadata?.branch === 'string') {
                    $label.branch = metadata.branch.trim()
                }
            })
            .catch(() => {
                // Branch metadata is optional when no dev server has generated it.
            })

        return () => controller.abort()
    }, [platform, $label])

    if (platform === platforms.PROD) {
        return null
    }

    return (
        <div id="used-platform">
            <div>{platform}-{version}</div>
            {platform === platforms.DEV && branch && (
                <div className="viewer-platform-branch wa-font-size-s">{branch}</div>
            )}
        </div>
    )
}
