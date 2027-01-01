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
 * Last modified: 2027-01-01
 *
 *
 * Copyright © 2027 LGS1920
 ******************************************************************************/

import {CloudControls, CloudSunControls} from '@Components/MainUI/CloudControls'
import {
    CLOUD_SUNSET_TONES, CLOUD_WIND_DIRECTIONS, MAX_TOTAL_CLOUD_LAYERS, makeCloudLayer, makeCloudScene,
    normalizeCloudState,
} from '@Core/ui/clouds/CloudState'
import {cleanup, fireEvent, render, screen, waitFor, within} from '@testing-library/react'
import {useState} from 'react'
import {afterEach, describe, expect, it, vi} from 'vitest'

vi.mock('@awesome.me/webawesome/dist/react', async () => {
    const React = await vi.importActual('react')

    /** Render a labeled select for the cloud-control interaction test. */
    const WaSelect = ({
        label, 'aria-label': ariaLabel, value, onChange, disabled, className, children,
    }) => {
        const selectChildren = Array.isArray(children) ? children : [children]
        const selectedIcon = selectChildren.find(child => child?.props?.slot === 'start')
        const endContent = selectChildren.find(child => child?.props?.slot === 'end')
        const options = selectChildren.filter(child => (
            child?.props?.slot !== 'start' && child?.props?.slot !== 'end'
        ))
        const Wrapper = label ? 'label' : 'div'

        return (
            <Wrapper>
                {label}
                {selectedIcon}
                <select
                    aria-label={label ?? ariaLabel}
                    value={value}
                    onChange={onChange}
                    disabled={disabled}
                    className={className}
                >
                    {options}
                </select>
                {endContent}
            </Wrapper>
        )
    }
    /** Render one native option for the mocked Web Awesome select. */
    const WaOption = ({value, label, children}) => {
        const optionChildren = React.Children.toArray(children)
        const startIcon = optionChildren.find(child => child?.props?.slot === 'start')

        return <option value={value} label={label} data-start-icon={startIcon?.props?.name}>{children}</option>
    }
    /** Render a labeled Web Awesome carousel with its configured navigation settings. */
    const WaCarousel = ({
        children, loop, navigation, orientation, 'slides-per-page': slidesPerPage, 'slides-per-move': slidesPerMove,
        ...props
    }) => (
        <section
            role="group"
            data-loop={loop ? 'true' : 'false'}
            data-navigation={navigation ? 'true' : 'false'}
            data-orientation={orientation}
            data-slides-per-page={slidesPerPage}
            data-slides-per-move={slidesPerMove}
            {...props}
        >
            {children}
        </section>
    )
    /** Render one slide in the mocked Web Awesome carousel. */
    const WaCarouselItem = ({children, ...props}) => <wa-carousel-item {...props}>{children}</wa-carousel-item>
    /** Render a Web Awesome tab group without shadow DOM. */
    const TabGroupContext = React.createContext('')
    const WaTabGroup = ({children, active, onWaTabShow, ...props}) => (
        <TabGroupContext.Provider value={active}>
            <div
                role="tablist"
                data-active={active}
                {...props}
                onClick={event => {
                    const tab = event.target.closest('button[data-panel]')
                    if (tab && event.currentTarget.contains(tab)) {
                        onWaTabShow?.({detail: {name: tab.dataset.panel}})
                    }
                }}
            >
                {children}
            </div>
        </TabGroupContext.Provider>
    )
    /** Render one Web Awesome tab as a native tab button. */
    const WaTab = ({children, panel, ...props}) => {
        const active = React.useContext(TabGroupContext)
        return <button type="button" role="tab" aria-selected={active === panel} data-panel={panel} {...props}>{children}</button>
    }
    /** Render only the selected mocked Web Awesome tab panel. */
    const WaTabPanel = ({children, name, ...props}) => {
        const active = React.useContext(TabGroupContext)
        return <section role="tabpanel" data-weather-panel={name} hidden={active !== name} {...props}>{children}</section>
    }
    /** Render cloud settings card content without Web Awesome shadow DOM. */
    const WaCard = ({children, _appearance, ...props}) => <article {...props}>{children}</article>
    /** Render a native button for Web Awesome action controls. */
    const WaButton = ({children, appearance, variant, size, ...props}) => (
        <button type="button" data-appearance={appearance} data-variant={variant} data-size={size} {...props}>
            {children}
        </button>
    )
    /** Render a labeled cloud count badge. */
    const WaBadge = ({children, _appearance, _variant, ...props}) => <span {...props}>{children}</span>
    /** Render an empty-state callout without Web Awesome shadow DOM. */
    const WaCallout = ({children, className, open, size, variant, appearance}) => (
        <div
            className={className}
            data-open={open ? 'true' : 'false'}
            data-size={size}
            data-variant={variant}
            data-appearance={appearance}
        >
            {children}
        </div>
    )
    /** Render a decorative icon placeholder for cloud actions. */
    const WaIcon = ({name, _variant, _slot, ...props}) => <span data-icon-name={name} {...props}/>
    /** Render tooltip text in a queryable wrapper for cloud action assertions. */
    const WaTooltip = ({for: target, placement, children}) => (
        <wa-tooltip id={'tooltip-' + target} for={target} data-placement={placement}>{children}</wa-tooltip>
    )
    /** Render a native checkbox for the cloud layer switch. */
    const WaSwitch = ({checked, onChange, children, disabled}) => (
        <label>
            <input type="checkbox" checked={checked} onChange={onChange} disabled={disabled}/>
            {children}
        </label>
    )
    /** Render a native slider for the cloud layer fields. */
    const WaSlider = ({label, value, min, max, step, onChange, disabled, children}) => (
        <label>
            {label}
            <input
                type="range"
                aria-label={label}
                value={value}
                min={min}
                max={max}
                step={step}
                onChange={onChange}
                disabled={disabled}
            />
            {children}
        </label>
    )

    return {
        WaBadge, WaButton, WaCallout, WaCard, WaCarousel, WaCarouselItem, WaDivider: () => null, WaIcon, WaOption,
        WaSelect, WaSlider, WaSwitch, WaTab, WaTabGroup, WaTabPanel, WaTooltip,
    }
})

/** Render cloud controls with the same normalization used by application settings. */
const CloudControlsHarness = ({initialCloud}) => {
    const [cloud, setCloud] = useState(initialCloud)
    /** Apply each control patch through the application's cloud-state normalizer. */
    const onUpdate = patch => setCloud(currentCloud => normalizeCloudState({...currentCloud, ...patch}))

    return <CloudControls cloud={cloud} unitSystem={0} onUpdate={onUpdate}/>
}

/** Render solar controls with application cloud-state normalization. */
const CloudSunControlsHarness = ({
    initialCloud,
    panel = 'daylight',
    testMode = null,
    onTestModeChange,
    replayAuto = false,
}) => {
    const [cloud, setCloud] = useState(initialCloud)
    /** Apply each control patch through the application's cloud-state normalizer. */
    const onUpdate = patch => setCloud(currentCloud => normalizeCloudState({...currentCloud, ...patch}))

    return <CloudSunControls
        panel={panel}
        cloud={cloud}
        testMode={testMode}
        onTestModeChange={onTestModeChange}
        replayAuto={replayAuto}
        onUpdate={onUpdate}
    />
}

describe('cloud controls', () => {
    afterEach(() => cleanup())

    it('shows six cloud thumbnails with a count for each cloud kind', () => {
        render(<CloudControls cloud={makeCloudScene('fair')} unitSystem={0} onUpdate={vi.fn()}/>)

        const gallery = screen.getByRole('group', {name: 'Cloud types'})
        expect(gallery.dataset.orientation).toBe('horizontal')
        expect(gallery.dataset.slidesPerPage).toBe('3')
        expect(gallery.dataset.slidesPerMove).toBe('1')
        expect(gallery.dataset.loop).toBe('true')
        expect(gallery.dataset.navigation).toBe('true')
        expect(within(gallery).getAllByRole('img')).toHaveLength(6)
        const cumulusCard = within(gallery).getByRole('img', {name: 'Cumulus clouds'}).closest('article')
        expect(within(cumulusCard).getByRole('img').getAttribute('src')).toBe('/assets/images/clouds/cumulus.webp')
        const cumulusOverlay = cumulusCard.querySelector('.cloud-kind-overlay')
        expect(cumulusOverlay).toBeTruthy()
        expect(within(cumulusCard).queryByRole('heading', {name: 'Cumulus'})).toBeNull()
        const cloudActionButtons = within(cumulusOverlay).getAllByRole('button')
        expect(cloudActionButtons.map(button => button.dataset.appearance)).toEqual(['filled', 'filled'])
        expect(cloudActionButtons.map(button => button.dataset.variant)).toEqual(['brand', 'danger'])
        expect(cloudActionButtons[0].querySelector('[data-icon-name]').dataset.iconName).toBe('plus')
        const thumbnailTooltip = cumulusCard.querySelector('wa-tooltip')
        expect(thumbnailTooltip.textContent).toBe('Cumulus')
        expect(thumbnailTooltip.getAttribute('for')).toBe(cumulusCard.id)
        expect(cumulusCard.querySelectorAll('wa-tooltip')).toHaveLength(1)
        expect(within(gallery).getAllByLabelText('1 active layer')).toHaveLength(2)
        expect(within(gallery).getAllByLabelText('0 active layers')).toHaveLength(4)
    })

    it('keeps cloned carousel thumbnails actionable with unique tooltip targets', async () => {
        const onUpdate = vi.fn()
        render(<CloudControls cloud={makeCloudScene('fair')} unitSystem={0} onUpdate={onUpdate}/>)

        const gallery = screen.getByRole('group', {name: 'Cloud types'})
        const originalSlide = gallery.querySelector('.cloud-kind-slide')
        const clonedSlide = originalSlide.cloneNode(true)
        clonedSlide.setAttribute('data-clone', '0')
        gallery.append(clonedSlide)

        const clonedCard = clonedSlide.querySelector('.cloud-kind-card')
        const clonedTooltip = clonedSlide.querySelector('wa-tooltip')
        const showTooltip = vi.fn()
        clonedTooltip.show = showTooltip
        fireEvent.mouseOver(clonedCard)
        await waitFor(() => {
            expect(clonedCard.id).not.toBe(originalSlide.querySelector('.cloud-kind-card').id)
            expect(clonedTooltip.getAttribute('for')).toBe(clonedCard.id)
        })
        expect(showTooltip).toHaveBeenCalledOnce()

        const galleryIds = Array.from(gallery.querySelectorAll('[id]'), element => element.id)
        expect(new Set(galleryIds).size).toBe(galleryIds.length)
        expect(clonedSlide.querySelector('[data-cloud-action="add"]').dataset.cloudKind).toBe('cumulus')

        fireEvent.click(clonedSlide.querySelector('[data-cloud-action="add"]'))
        fireEvent.click(clonedSlide.querySelector('[data-cloud-action="remove"]'))

        expect(onUpdate).toHaveBeenCalledTimes(2)
        expect(onUpdate).toHaveBeenNthCalledWith(1, expect.objectContaining({
            scene: 'custom',
            layers: expect.arrayContaining([expect.objectContaining({kind: 'cumulus'})]),
        }))
    })

    it('keeps cloud type selection out of the active layer settings', () => {
        render(<CloudControlsHarness initialCloud={makeCloudScene('fair')}/>)

        expect(screen.getByRole('heading', {name: 'Layer settings · Cumulus'})).toBeTruthy()
        expect(screen.queryByRole('combobox', {name: 'Cloud type'})).toBeNull()
    })

    it('renders Sunrise, Sunset, and Environment tabs after the Sun elevation control', () => {
        render(<CloudSunControls cloud={makeCloudScene('fair')} onUpdate={vi.fn()}/>)

        expect(screen.getByRole('slider', {name: 'Sun azimuth'})).toBeTruthy()
        expect(screen.getByRole('slider', {name: 'Sun elevation'})).toBeTruthy()
        expect(screen.getByRole('tab', {name: 'Sunrise'})).toBeTruthy()
        expect(screen.getByRole('tab', {name: 'Sunset'}).getAttribute('aria-selected')).toBe('true')
        expect(screen.getByRole('tab', {name: 'Environment'})).toBeTruthy()
        expect(screen.getByRole('slider', {name: 'Sunset intensity'})).toBeTruthy()
        expect(screen.queryByRole('slider', {name: 'Aurora intensity'})).toBeNull()
        fireEvent.click(screen.getByRole('tab', {name: 'Environment'}))
        expect(screen.getByRole('slider', {name: 'Cloud iridescence'})).toBeTruthy()
        expect(screen.getByRole('slider', {name: 'Terrain illumination'})).toBeTruthy()
    })

    it.each([
        ['daylight', 'daylight', 'Stop Daylight test'],
        ['night', 'night', 'Stop Night time test'],
    ])('shows a rotating icon while the %s test is running', (panel, mode, actionLabel) => {
        const onTestModeChange = vi.fn()
        render(<CloudSunControlsHarness
            panel={panel}
            initialCloud={makeCloudScene('fair')}
            testMode={mode}
            onTestModeChange={onTestModeChange}
        />)

        const stopTestButton = screen.getByRole('button', {name: actionLabel})
        expect(stopTestButton.getAttribute('aria-pressed')).toBe('true')
        expect(stopTestButton.querySelector('[data-icon-name="arrows-rotate"]')?.getAttribute('animation')).toBe('spin')

        fireEvent.click(stopTestButton)

        expect(onTestModeChange).toHaveBeenCalledWith(null)
    })

    it.each([
        ['daylight', 'daylight', 'Test Daylight settings'],
        ['night', 'night', 'Test Night time settings'],
    ])('starts the %s test from its settings panel', (panel, mode, actionLabel) => {
        const onTestModeChange = vi.fn()
        render(<CloudSunControlsHarness
            panel={panel}
            initialCloud={makeCloudScene('fair')}
            onTestModeChange={onTestModeChange}
        />)

        fireEvent.click(screen.getByRole('button', {name: actionLabel}))

        expect(onTestModeChange).toHaveBeenCalledWith(mode)
    })

    it('keeps the Night Test action available when Night mode is enabled', () => {
        render(<CloudSunControlsHarness
            panel="night"
            initialCloud={{...makeCloudScene('fair'), nightViewEnabled: true}}
        />)

        const sceneBrightness = screen.getByRole('slider', {name: 'Scene brightness'})
        const testButton = screen.getByRole('button', {name: 'Test Night time settings'})
        expect(testButton.classList.contains('weather-night-test-button')).toBe(true)
        expect(sceneBrightness.compareDocumentPosition(testButton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    })

    it('keeps the Weather Moon phase configurable when night mode is disabled outside Replay', () => {
        render(<CloudSunControlsHarness panel="night" initialCloud={makeCloudScene('fair')}/>)

        const moonPhaseSelect = screen.getByRole('combobox', {name: 'Moon phase'})
        expect(moonPhaseSelect.value).toBe('auto')
        expect(screen.getByText(
            'Night mode is disabled. The Moon phase setting remains available for Weather and Fixed Replay.',
        )).toBeTruthy()

        fireEvent.change(moonPhaseSelect, {target: {value: 'fullMoon'}})

        expect(moonPhaseSelect.value).toBe('fullMoon')
        expect(screen.queryByRole('slider', {name: 'Moon intensity'})).toBeNull()
    })

    it('forces the Moon phase to route time during Replay Auto without replacing the saved Weather choice', () => {
        render(<CloudSunControlsHarness
            panel="night"
            initialCloud={{...makeCloudScene('fair'), moonPhase: 'fullMoon'}}
            replayAuto
        />)

        const moonPhaseSelect = screen.getByRole('combobox', {name: 'Moon phase'})
        expect(moonPhaseSelect.value).toBe('auto')
        expect(moonPhaseSelect.disabled).toBe(true)
        expect(screen.getByText(/Auto Replay follows route time for the Moon phase/)).toBeTruthy()
    })

    it('shows Daylight controls while its temporary Test is active without enabling the saved switch', () => {
        render(<CloudSunControlsHarness
            initialCloud={{...makeCloudScene('fair'), daylightEnabled: false}}
            testMode="daylight"
        />)

        expect(screen.getByRole('slider', {name: 'Sun azimuth'})).toBeTruthy()
        expect(screen.getByRole('slider', {name: 'Sun elevation'})).toBeTruthy()
        expect(screen.queryByText('Day mode is disabled. Turn it on above to adjust daylight settings.')).toBeNull()
    })

    it('shows Night controls while its temporary Test is active without enabling the saved switch', () => {
        render(<CloudSunControlsHarness
            panel="night"
            initialCloud={{...makeCloudScene('fair'), nightViewEnabled: false}}
            testMode="night"
        />)

        expect(screen.getByRole('slider', {name: 'Moon intensity'})).toBeTruthy()
        expect(screen.getByRole('slider', {name: 'Scene brightness'})).toBeTruthy()
        expect(screen.queryByText('Night mode is disabled. The Moon phase setting remains available for Weather and Fixed Replay.')).toBeNull()
    })

    it('shows Moon phase and intensity controls with auroras in Night lighting', () => {
        const nightCloud = {...makeCloudScene('fair'), nightViewEnabled: true}
        render(<CloudSunControlsHarness panel="night" initialCloud={nightCloud}/>)

        fireEvent.click(screen.getByRole('checkbox', {name: 'Auroras'}))

        const moonPhaseSelect = screen.getByRole('combobox', {name: 'Moon phase'})
        expect(moonPhaseSelect).toBeTruthy()
        expect(Array.from(moonPhaseSelect.options).map(option => option.dataset.startIcon)).toEqual([
            'clock',
            'moon-new',
            'moon-waxing-crescent',
            'moon-first-quarter',
            'moon-waxing-gibbous',
            'moon-full',
            'moon-waning-gibbous',
            'moon-last-quarter',
            'moon-waning-crescent',
        ])
        expect(screen.getByRole('slider', {name: 'Moon intensity'})).toBeTruthy()
        expect(screen.getByRole('slider', {name: 'Scene brightness'})).toBeTruthy()
        expect(screen.getByRole('slider', {name: 'Aurora intensity'})).toBeTruthy()
        expect(screen.queryByRole('combobox', {name: 'Sun effect'})).toBeNull()
    })

    it('uses a Web Awesome select to choose the active cloud layer', () => {
        render(<CloudControlsHarness initialCloud={makeCloudScene('fair')}/>)

        const layerSelect = screen.getByRole('combobox', {name: 'Cloud layer'})
        const cumulusOption = within(layerSelect).getByRole('option', {name: /Cumulus/})
        const cirrusOption = within(layerSelect).getByRole('option', {name: /Cirrus/})

        expect(cumulusOption.selected).toBe(true)
        expect(cirrusOption.selected).toBe(false)
        fireEvent.change(layerSelect, {target: {value: cirrusOption.value}})

        expect(cirrusOption.selected).toBe(true)
        expect(layerSelect.classList.contains('cloud-layer-select')).toBe(true)
        expect(screen.queryByText('Active layer')).toBeNull()
        expect(screen.getByRole('heading', {name: 'Layer settings · Cirrus'})).toBeTruthy()
        expect(screen.getByRole('button', {name: 'Hide Cirrus layer 2'})).toBeTruthy()
    })

    it('moves a saved northeast sunrise due east and frames that same position', () => {
        const cloud = {...makeCloudScene(), sunEffectMode: 'sunrise', sunAzimuth: 45, sunElevation: 7}
        const frame = vi.fn()
        const update = vi.fn()
        render(<CloudSunControls cloud={cloud} onUpdate={update} onFrameSun={frame}/>)
        fireEvent.click(screen.getByRole('button', {name: /Set sunrise due east/}))
        expect(update).toHaveBeenCalledWith({sunAzimuth: 90})
        expect(frame).toHaveBeenCalledWith(expect.objectContaining({sunAzimuth: 90, sunElevation: 7}))
    })

    it('keeps Center sun in view available on the Environment tab', () => {
        const cloud = makeCloudScene()
        const frame = vi.fn(() => 'Terrain blocks the sun.')
        render(<CloudSunControls cloud={cloud} onUpdate={vi.fn()} onFrameSun={frame}/>)
        fireEvent.click(screen.getByRole('tab', {name: 'Environment'}))
        fireEvent.click(screen.getByRole('button', {name: 'Center sun in view'}))
        expect(frame).toHaveBeenCalledWith(cloud)
        expect(screen.getByRole('status').textContent).toContain('Terrain')
    })

    it('keeps Center sun in view available when Day mode is disabled', () => {
        const cloud = {...makeCloudScene(), daylightEnabled: false}
        const frame = vi.fn()
        render(<CloudSunControls cloud={cloud} onUpdate={vi.fn()} onFrameSun={frame}/>)

        fireEvent.click(screen.getByRole('button', {name: 'Center sun in view'}))

        expect(frame).toHaveBeenCalledWith(cloud)
    })

    it('restores independent solar bearings and elevations when switching modes', () => {
        render(<CloudSunControlsHarness initialCloud={makeCloudScene('fair')}/>)
        const sunriseTab = screen.getByRole('tab', {name: 'Sunrise'})
        const sunsetTab = screen.getByRole('tab', {name: 'Sunset'})
        const azimuth = screen.getByRole('slider', {name: 'Sun azimuth'})
        const elevation = screen.getByRole('slider', {name: 'Sun elevation'})
        expect(elevation.max).toBe('90')
        expect([azimuth.value, elevation.value]).toEqual(['270', '2'])
        fireEvent.change(azimuth, {target: {value: '245'}})
        fireEvent.change(elevation, {target: {value: '-1'}})
        fireEvent.click(sunriseTab)
        expect([azimuth.value, elevation.value]).toEqual(['90', '4'])
        fireEvent.change(azimuth, {target: {value: '110'}})
        fireEvent.change(elevation, {target: {value: '90'}})
        fireEvent.click(sunsetTab)
        expect([azimuth.value, elevation.value]).toEqual(['245', '-1'])
        fireEvent.click(sunriseTab)
        expect([azimuth.value, elevation.value]).toEqual(['110', '90'])
    })

    it('explains why water controls are unavailable on terrain without masks', () => {
        render(<CloudSunControls cloud={makeCloudScene()} waterMask={false} onUpdate={vi.fn()}/>)
        fireEvent.click(screen.getByRole('tab', {name: 'Environment'}))
        expect(screen.getByRole('status').textContent).toContain('water mask')
        expect(screen.getByRole('slider', {name: 'Wave speed'}).disabled).toBe(true)
        expect(screen.getByRole('slider', {name: 'Water reflection'}).disabled).toBe(true)
        expect(screen.getByRole('slider', {name: 'Terrain illumination'}).disabled).toBe(false)
    })

    it('remembers the light propagation sliders and wave speed separately for dawn and dusk', () => {
        render(<CloudSunControlsHarness initialCloud={makeCloudScene('fair')}/>)
        const sunriseTab = screen.getByRole('tab', {name: 'Sunrise'})
        const sunsetTab = screen.getByRole('tab', {name: 'Sunset'})
        const environmentTab = screen.getByRole('tab', {name: 'Environment'})
        const labels = ['Terrain illumination', 'Cloud illumination', 'Water reflection', 'Atmospheric scattering', 'Wave speed']
        /** Read the five visible propagation settings in panel order. */
        const values = () => labels.map(name => screen.getByRole('slider', {name}).value)

        fireEvent.click(environmentTab)
        labels.forEach((name, index) => {
            fireEvent.change(screen.getByRole('slider', {name}), {target: {value: String(index * 10)}})
        })
        fireEvent.click(sunriseTab)
        fireEvent.click(environmentTab)
        expect(values()).toEqual(['55', '65', '45', '50', '35'])
        fireEvent.click(sunsetTab)
        fireEvent.click(environmentTab)
        expect(values()).toEqual(['0', '10', '20', '30', '40'])
    })

    it('lets the user switch between sunrise colors and adjustable sunset lighting', () => {
        render(<CloudSunControlsHarness initialCloud={makeCloudScene('fair')}/>)

        const sunriseTab = screen.getByRole('tab', {name: 'Sunrise'})
        const sunsetTab = screen.getByRole('tab', {name: 'Sunset'})
        const environmentTab = screen.getByRole('tab', {name: 'Environment'})
        const warmthSlider = screen.getByRole('slider', {name: 'Sunset intensity'})
        const toneSelect = screen.getByRole('combobox', {name: 'Sunset tone'})

        expect(sunsetTab.getAttribute('aria-selected')).toBe('true')
        expect(warmthSlider.value).toBe('90')
        expect(toneSelect.value).toBe('mixed')
        expect(within(toneSelect).getAllByRole('option').map(option => option.value)).toEqual(
            Object.keys(CLOUD_SUNSET_TONES),
        )
        fireEvent.change(warmthSlider, {target: {value: '80'}})
        fireEvent.change(toneSelect, {target: {value: 'rose'}})

        expect(warmthSlider.value).toBe('80')
        expect(toneSelect.value).toBe('rose')
        fireEvent.click(environmentTab)
        const iridescenceSlider = screen.getByRole('slider', {name: 'Cloud iridescence'})
        expect(iridescenceSlider.value).toBe('35')
        fireEvent.change(iridescenceSlider, {target: {value: '55'}})

        fireEvent.click(sunriseTab)
        const dawnHalo = screen.getByRole('slider', {name: 'Sunrise halo intensity'})
        fireEvent.change(dawnHalo, {target: {value: '20'}})
        expect(screen.getByRole('slider', {name: 'Sunrise disk brightness'}).value).toBe('70')
        expect(screen.queryByRole('slider', {name: 'Sunset intensity'})).toBeNull()
        expect(screen.queryByRole('combobox', {name: 'Sunset tone'})).toBeNull()

        fireEvent.click(sunsetTab)
        expect(screen.getByRole('slider', {name: 'Sunset intensity'}).value).toBe('80')
        expect(screen.getByRole('combobox', {name: 'Sunset tone'}).value).toBe('rose')
        expect(screen.getByRole('slider', {name: 'Sunset halo intensity'}).value).toBe('75')
        fireEvent.click(sunriseTab)
        expect(screen.getByRole('slider', {name: 'Sunrise halo intensity'}).value).toBe('20')
        fireEvent.click(environmentTab)
        expect(screen.getByRole('slider', {name: 'Cloud iridescence'}).value).toBe('55')
    })

    it('clones the selected layer with its settings and places its action inside the select', () => {
        render(<CloudControlsHarness initialCloud={makeCloudScene('fair')}/>)

        const layerSelect = screen.getByRole('combobox', {name: 'Cloud layer'})
        const sourceId = layerSelect.value
        fireEvent.change(screen.getByRole('slider', {name: 'Base altitude'}), {target: {value: '2500'}})

        const cloneButton = screen.getByRole('button', {name: 'Clone cloud layer: Cumulus layer 1'})
        expect(cloneButton.closest('[slot="end"]')).toBeTruthy()
        fireEvent.click(cloneButton)

        expect(layerSelect.value).not.toBe(sourceId)
        expect(within(layerSelect).getAllByRole('option')).toHaveLength(3)
        expect(within(layerSelect).getAllByRole('option').map(option => option.label))
            .toEqual(['Cumulus', 'Cumulus', 'Cirrus'])
        expect(screen.getByRole('slider', {name: 'Base altitude'}).value).toBe('2500')
        expect(screen.getByRole('button', {name: 'Hide Cumulus layer 2'})).toBeTruthy()
    })

    it('disables cloning when the cloud layer limit is reached', () => {
        const cloud = makeCloudScene('all')
        const fullCloud = {
            ...cloud,
            scene: 'custom',
            layers: [
                ...cloud.layers,
                ...Array.from({length: MAX_TOTAL_CLOUD_LAYERS - cloud.layers.length}, (_, index) => (
                    makeCloudLayer('cumulus', cloud.layers.length + index + 1)
                )),
            ],
        }
        render(<CloudControls cloud={fullCloud} unitSystem={0} onUpdate={vi.fn()}/>)

        const cloneButton = screen.getByRole('button', {name: /Clone cloud layer/})
        expect(cloneButton.disabled).toBe(false)
        fireEvent.click(cloneButton)
        expect(screen.getByText('This scene already has the maximum of 10 layers. Remove one before adding another.'))
            .toBeTruthy()
    })

    it('adds duplicate kinds, selects the new layer, and keeps the count current', () => {
        render(<CloudControlsHarness initialCloud={makeCloudScene('fair')}/>)

        const addStratus = screen.getByRole('button', {name: 'Add cloud layer: Stratus'})
        fireEvent.click(addStratus)
        fireEvent.click(addStratus)

        expect(screen.getByRole('heading', {name: 'Layer settings · Stratus'})).toBeTruthy()
        expect(screen.getByRole('slider', {name: 'Base altitude'}).value).toBe('350')
        const stratusCard = within(screen.getByRole('group', {name: 'Cloud types'}))
            .getByRole('img', {name: 'Stratus clouds'}).closest('.cloud-kind-slide')
        expect(within(stratusCard).getByLabelText('2 active layers').textContent).toBe('2')
        const layerSelect = screen.getByRole('combobox', {name: 'Cloud layer'})
        expect(within(layerSelect).getAllByRole('option').map(option => option.label))
            .toContain('Stratus')
        expect(addStratus.disabled).toBe(false)
    })

    it('removes one selected occurrence of a duplicated cloud kind', () => {
        const initialCloud = {
            ...makeCloudScene('mixed'),
            scene: 'custom',
            layers: [
                {...makeCloudLayer('stratus', 1), id: 'selected-stratus', base: 350},
                {...makeCloudLayer('stratus', 2), id: 'other-stratus', base: 750},
                {...makeCloudLayer('cirrus', 3), id: 'cirrus-layer'},
            ],
        }
        render(<CloudControlsHarness initialCloud={initialCloud}/>)

        fireEvent.click(screen.getByRole('button', {name: /Remove cloud layer: Stratus layer 1$/}))

        const stratusCard = within(screen.getByRole('group', {name: 'Cloud types'}))
            .getByRole('img', {name: 'Stratus clouds'}).closest('.cloud-kind-slide')
        expect(within(stratusCard).getByLabelText('1 active layer').textContent).toBe('1')
        expect(screen.getByRole('slider', {name: 'Base altitude'}).value).toBe('750')
        const layerSelect = screen.getByRole('combobox', {name: 'Cloud layer'})
        expect(within(layerSelect).getAllByRole('option').map(option => option.label))
            .toContain('Stratus')
    })

    it('shows a callout for a disabled layer and hides its settings', () => {
        render(<CloudControlsHarness initialCloud={makeCloudScene('fair')}/>)

        fireEvent.click(screen.getByRole('button', {name: 'Hide Cumulus layer 1'}))
        expect(screen.getByRole('group', {name: /^Active layers/}).textContent).toContain('Hidden')
        const disabledCallout = screen.getByText('Cumulus layer is disabled').closest('.cloud-layer-empty-state')
        expect(disabledCallout).toBeTruthy()
        expect(within(disabledCallout).queryByRole('button')).toBeNull()
        expect(disabledCallout.querySelector('strong')).toBeNull()
        expect(disabledCallout.dataset.size).toBe('s')
        expect(disabledCallout.dataset.variant).toBe('warning')
        expect(disabledCallout.dataset.appearance).toBe('outlined')
        expect(disabledCallout.querySelector('[slot="icon"]').dataset.iconName).toBe('triangle-exclamation')
        expect(screen.queryByRole('slider', {name: 'Base altitude'})).toBeNull()
        expect(screen.queryByRole('combobox', {name: 'Wind direction'})).toBeNull()

        fireEvent.click(screen.getByRole('button', {name: 'Show Cumulus layer 1'}))
        expect(screen.getByRole('group', {name: /^Active layers/}).textContent).toContain('Shown')
        expect(screen.getByRole('slider', {name: 'Base altitude'})).toBeTruthy()
        expect(screen.getByRole('combobox', {name: 'Wind direction'})).toBeTruthy()

        fireEvent.click(screen.getByRole('button', {name: 'Remove cloud layer: Cumulus layer 1'}))
        expect(screen.getByRole('heading', {name: 'Layer settings · Cirrus'})).toBeTruthy()
        fireEvent.click(screen.getByRole('button', {name: 'Remove cloud layer: Cirrus layer 1'}))

        expect(screen.getByText('No cloud layer selected')).toBeTruthy()
        expect(screen.queryByRole('slider', {name: 'Base altitude'})).toBeNull()
    })

    it('keeps cloud thumbnails and layer options non-draggable', () => {
        render(<CloudControlsHarness initialCloud={makeCloudScene('fair')}/>)

        const gallery = screen.getByRole('group', {name: 'Cloud types'})
        const selector = screen.getByRole('group', {name: /^Active layers/})
        const layerSelect = within(selector).getByRole('combobox', {name: 'Cloud layer'})
        const cloudFrames = gallery.querySelectorAll('.cloud-kind-image-frame')

        expect(cloudFrames).toHaveLength(6)
        expect(Array.from(cloudFrames).every(frame => frame.draggable === false)).toBe(true)
        expect(gallery.querySelectorAll('[draggable="true"]')).toHaveLength(0)
        expect(within(layerSelect).getAllByRole('option').every(option => option.draggable === false)).toBe(true)
    })

    it('offers eight compass bearings and saves the selected wind-from direction', () => {
        const cloud = makeCloudScene('fair')
        const onUpdate = vi.fn()
        render(<CloudControls cloud={cloud} unitSystem={0} onUpdate={onUpdate}/>)

        const windDirection = screen.getByRole('combobox', {name: 'Wind direction'})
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

    it('rotates a location arrow for every wind option and the selected direction', () => {
        render(<CloudControls cloud={makeCloudScene('fair')} unitSystem={0} onUpdate={vi.fn()}/>)

        const windDirection = screen.getByRole('combobox', {name: 'Wind direction'})
        const selectedIcon = windDirection.closest('label').querySelector('.cloud-wind-direction-icon')
        const optionArrows = within(windDirection).getAllByRole('option').map(option => {
            const icon = option.querySelector('.cloud-wind-direction-icon')
            return {label: option.textContent, name: icon.dataset.iconName, transform: icon.style.transform}
        })

        expect(selectedIcon.dataset.iconName).toBe('location-arrow-up')
        expect(selectedIcon.style.transform).toBe('rotate(270deg)')
        expect(optionArrows).toEqual(CLOUD_WIND_DIRECTIONS.map(({label, degrees}) => ({
            label,
            name: 'location-arrow-up',
            transform: `rotate(${(degrees + 180) % 360}deg)`,
        })))
    })

    it('reorders layers after a base altitude edit and keeps the selected layer active', () => {
        const initialCloud = {
            ...makeCloudScene('mixed'),
            scene: 'custom',
            layers: [
                {...makeCloudLayer('cirrus', 1), id: 'high-layer', base: 8500},
                {...makeCloudLayer('stratus', 2), id: 'low-layer', base: 350},
            ],
        }
        render(<CloudControlsHarness initialCloud={initialCloud}/>)

        const layerSelect = screen.getByRole('combobox', {name: 'Cloud layer'})
        /** Read cloud-layer option labels in their current altitude order. */
        const readLayerLabels = () => within(layerSelect).getAllByRole('option').map(option => option.label)

        expect(readLayerLabels()).toEqual(['Stratus', 'Cirrus'])
        const stratusOption = within(layerSelect).getByRole('option', {name: /Stratus/})
        fireEvent.change(layerSelect, {target: {value: stratusOption.value}})
        fireEvent.change(screen.getByRole('slider', {name: 'Base altitude'}), {target: {value: '10000'}})

        expect(screen.getByRole('slider', {name: 'Base altitude'}).value).toBe('10000')
        expect(readLayerLabels()).toEqual(['Cirrus', 'Stratus'])
    })
})
