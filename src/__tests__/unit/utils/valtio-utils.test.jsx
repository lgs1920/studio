/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: valtio-utils.test.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-09-22
 * Last modified: 2026-12-26
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

// @vitest-environment jsdom

import {act, cleanup, render, renderHook, screen} from '@testing-library/react'
import {proxy, snapshot}                    from 'valtio'
import {afterEach, describe, expect, it}    from 'vitest'
import {useOptionalSnapshot, useProxyValue}                      from '@Utils/ValtioUtils'

const Probe = ({state}) => {
    const visible = useProxyValue(state, value => value.journey.visible, false)

    return <span data-testid="value">{visible ? 'visible' : 'hidden'}</span>
}

describe('useProxyValue', () => {
    afterEach(() => cleanup())

    it('updates from a scalar selection without requiring a deep snapshot', () => {
        const state = proxy({
            journey: {
                visible: true,
                geometry: {
                    coordinates: Array.from({length: 2405}, (_, index) => [index, index]),
                },
            },
        })

        render(<Probe state={state}/>)
        expect(screen.getByTestId('value').textContent).toBe('visible')

        act(() => { state.journey.geometry.coordinates.push([2405, 2405]) })
        expect(screen.getByTestId('value').textContent).toBe('visible')

        act(() => { state.journey.visible = false })
        expect(screen.getByTestId('value').textContent).toBe('hidden')
    })
})

describe('useOptionalSnapshot', () => {
    afterEach(() => cleanup())

    it('switches from a fallback to plain data and follows only the active proxy', () => {
        const $first = proxy({name: 'first'})
        const $second = proxy({name: 'second'})
        const {result, rerender} = renderHook(state => useOptionalSnapshot(state, {name: 'empty'}).name)

        expect(result.current).toBe('empty')
        rerender({name: 'plain'})
        expect(result.current).toBe('plain')
        rerender($first)
        expect(result.current).toBe('first')
        rerender($second)
        act(() => { $first.name = 'stale' })
        expect(result.current).toBe('second')
        act(() => { $second.name = 'updated' })
        expect(result.current).toBe('updated')
    })

    it('clones frozen snapshots before creating a local proxy', () => {
        const $context = proxy({widgetEditor: true})
        const {result, rerender} = renderHook(
            state => useOptionalSnapshot(state, {widgetEditor: false}).widgetEditor,
            {initialProps: snapshot($context)},
        )

        expect(result.current).toBe(true)

        act(() => { $context.widgetEditor = false })
        rerender(snapshot($context))

        expect(result.current).toBe(false)
    })

    it('treats a null fallback as an empty object', () => {
        const {result} = renderHook(() => useOptionalSnapshot(undefined, null))

        expect(result.current).toEqual({})
    })
})
