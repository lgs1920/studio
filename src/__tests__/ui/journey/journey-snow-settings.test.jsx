/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: journey-snow-settings.test.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-25
 * Last modified: 2026-12-25
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import { JourneySnowSettings } from '@Editor/journey/JourneySnowSettings'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@awesome.me/webawesome/dist/react', () => {
    const Card = ({children}) => <section>{children}</section>
    const Switch = ({checked, children, onChange}) => (
        <label>
            <input type="checkbox" aria-label={children} checked={checked} onChange={onChange}/>
            {children}
        </label>
    )
    const NumberInput = ({label, value, onChange, min, max, step}) => (
        <label>
            {label}
            <input type="number" aria-label={label} value={value} min={min} max={max} step={step} onChange={onChange}/>
        </label>
    )

    return {WaCard: Card, WaNumberInput: NumberInput, WaSwitch: Switch}
})

describe('Journey snow settings controls', () => {
    beforeEach(() => {
        vi.restoreAllMocks()
    })

    afterEach(() => {
        cleanup()
    })

    it('shows altitude only when enabled and persists the switch on the supplied Journey', async () => {
        const journey = {slug: 'journey-one', snow: {enabled: false, height: 1000}}
        const onChange = vi.fn(patch => {
            journey.snow = {...journey.snow, ...patch}
        })
        const view = render(<JourneySnowSettings journey={journey} onChange={onChange}/>)

        expect(screen.queryByRole('spinbutton', {name: 'Snow altitude'})).toBeNull()
        fireEvent.click(screen.getByRole('checkbox', {name: 'Add snow'}))

        await waitFor(() => expect(onChange).toHaveBeenCalledWith({enabled: true}))
        expect(journey.snow).toEqual({enabled: true, height: 1000})
        view.rerender(<JourneySnowSettings journey={journey} onChange={onChange}/>)
        expect(screen.getByRole('spinbutton', {name: 'Snow altitude'}).value).toBe('1000')
    })

    it('saves the snowline altitude separately for the Journey being edited', async () => {
        const firstJourney = {slug: 'journey-one', snow: {enabled: true, height: 1000}}
        const secondJourney = {slug: 'journey-two', snow: {enabled: true, height: 2400}}
        const onChange = vi.fn(patch => {
            firstJourney.snow = {...firstJourney.snow, ...patch}
        })
        const view = render(<JourneySnowSettings journey={firstJourney} onChange={onChange}/>)

        fireEvent.change(screen.getByRole('spinbutton', {name: 'Snow altitude'}), {target: {value: '1850'}})
        await waitFor(() => expect(onChange).toHaveBeenCalledWith({height: 1850}))
        expect(firstJourney.snow.height).toBe(1850)

        view.rerender(<JourneySnowSettings journey={secondJourney} onChange={onChange}/>)
        expect(screen.getByRole('spinbutton', {name: 'Snow altitude'}).value).toBe('2400')
        expect(secondJourney.snow.height).toBe(2400)
    })

    it('ignores an empty or non-numeric altitude value', () => {
        const journey = {slug: 'journey-one', snow: {enabled: true, height: 1000}}
        const onChange = vi.fn()
        render(<JourneySnowSettings journey={journey} onChange={onChange}/>)

        fireEvent.change(screen.getByRole('spinbutton', {name: 'Snow altitude'}), {target: {value: ''}})
        expect(onChange).not.toHaveBeenCalled()
    })
})
