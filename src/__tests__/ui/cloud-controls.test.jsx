/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: cloud-controls.test.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-27
 * Last modified: 2026-12-27
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {CloudControls} from '@Components/MainUI/CloudControls'
import {makeCloudScene} from '@Core/ui/clouds/CloudState'
import {cleanup, fireEvent, render, screen, within} from '@testing-library/react'
import {afterEach, describe, expect, it, vi} from 'vitest'

vi.mock('@awesome.me/webawesome/dist/react', () => {
    /** Render a labeled select for the cloud-control interaction test. */
    const WaSelect = ({label, value, onChange, disabled, children}) => (
        <label>
            {label}
            <select aria-label={label} value={value} onChange={onChange} disabled={disabled}>{children}</select>
        </label>
    )
    /** Render one native option for the mocked Web Awesome select. */
    const WaOption = ({value, children}) => <option value={value}>{children}</option>
    /** Render cloud settings card content without Web Awesome shadow DOM. */
    const WaCard = ({children}) => <section>{children}</section>
    /** Render a native checkbox for the cloud layer switch. */
    const WaSwitch = ({checked, onChange, children, disabled}) => (
        <label>
            <input type="checkbox" checked={checked} onChange={onChange} disabled={disabled}/>
            {children}
        </label>
    )
    /** Render a native slider for the cloud layer fields. */
    const WaSlider = ({label, value, minimum, maximum, step, onChange, disabled, children}) => (
        <label>
            {label}
            <input
                type="range"
                aria-label={label}
                value={value}
                min={minimum}
                max={maximum}
                step={step}
                onChange={onChange}
                disabled={disabled}
            />
            {children}
        </label>
    )

    return {WaCard, WaDivider: () => null, WaOption, WaSelect, WaSlider, WaSwitch}
})

describe('cloud controls', () => {
    afterEach(() => cleanup())

    it('offers eight compass bearings and saves the selected wind-from direction', () => {
        const cloud = makeCloudScene('fair')
        const onUpdate = vi.fn()
        render(<CloudControls cloud={cloud} unitSystem={0} onUpdate={onUpdate}/>)

        const windDirection = screen.getByRole('combobox', {name: 'Direction du vent'})
        expect(within(windDirection).getAllByRole('option').map(option => option.textContent)).toEqual([
            'N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW',
        ])

        fireEvent.change(windDirection, {target: {value: '315'}})
        expect(onUpdate).toHaveBeenCalledWith({
            scene: 'custom',
            layers: cloud.layers.map((layer, index) => index === 0
                ? {...layer, windDirection: 315, id: layer.id}
                : layer),
        })
    })
})
