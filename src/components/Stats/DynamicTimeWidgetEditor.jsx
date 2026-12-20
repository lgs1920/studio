/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: DynamicTimeWidgetEditor.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-13
 * Last modified: 2026-12-20
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import { BackgroundElement } from '@Components/MainUI/widgets/editor/elements/BackgroundElement'
import { BorderElement } from '@Components/MainUI/widgets/editor/elements/BorderElement'
import { ColorElement } from '@Components/MainUI/widgets/editor/elements/ColorElement'
import { RotationElement } from '@Components/MainUI/widgets/editor/elements/RotationElement'
import { LGSScrollbars } from '@Components/MainUI/LGSScrollbars'
import { DYNAMIC_TIME_WIDGET, WIDGET_FONT_FAMILIES, WIDGET_SYSTEM_FONT_STACK } from '@Core/constants'
import { useOptionalSnapshot } from '@Utils/ValtioUtils'
import { WaCard, WaDivider, WaIcon, WaNumberInput, WaOption, WaSelect, WaSwitch } from '@awesome.me/webawesome/dist/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSnapshot } from 'valtio'

const DYNAMIC_TIME_DATE_FORMAT_OPTIONS = [
    {label: 'Short', value: 'short'},
    {label: 'Short with weekday', value: 'shortWeekday'},
    {label: 'Long', value: 'long'},
    {label: 'Long with weekday', value: 'longWeekday'},
]

/**
 * Edit time formatting and visual styles for a Dynamic Time widget instance.
 * @param {Object} props - Widget identity and resolved editor position.
 * @param {string} props.entity - Unique widget instance identifier.
 * @param {Object|null} [props.position=null] - Host position and current rotation.
 * @returns {import('react').ReactElement} Dynamic Time editor controls.
 */
export const DynamicTimeWidgetEditor = ({entity, position = null}) => {
    const journey = lgs.theJourney
    const $journeyMetrics = journey?.metrics ?? lgs.stores.main.components.journeyStats
    const journeyMetrics = useSnapshot($journeyMetrics)
    const journeyDate = useMemo(
        () => journeyMetrics?.points ? journey?.getDate?.() ?? {} : {},
        [journey, journeyMetrics?.points],
    )
    const hasJourneyDate = Boolean((journey?.hasTime ?? false) && journeyDate.start && journeyDate.stop)
    const $configuration = lgs.settings.widgets?.[DYNAMIC_TIME_WIDGET]?.configuration
    const configuration = useOptionalSnapshot($configuration, {default: {}, user: {}, elements: {}})
    const element = useMemo(() => (
        configuration.elements?.[entity] ?? configuration.user ?? configuration.default ?? {}
    ), [configuration, entity])
    const swatches = useOptionalSnapshot(lgs.settings.swatches, {list: []}).list.join(';')
    const positionRotation = Number(position?.rotate) || 0
    const [rotationOverride, setRotationOverride] = useState(null)
    const widgetBoundsFrame = useRef(null)
    const moveableBoundsFrame = useRef(null)
    const localRotation = rotationOverride?.source === positionRotation
        ? rotationOverride.value
        : positionRotation
    const hourFormat = element.hourFormat === '12' ? '12' : '24'
    const dateAlignment = element.dateAlignment === 'vertical' ? 'vertical' : 'horizontal'
    const dateFormat = DYNAMIC_TIME_DATE_FORMAT_OPTIONS.some(option => option.value === element.dateFormat)
        ? element.dateFormat
        : 'long'
    const fontFamily = element.fontFamily ?? 'Roboto Condensed'
    const fontSize = Math.min(144, Math.max(8, Number(element.size) || 40))
    const daySize = Math.min(fontSize, Math.max(8, Number(element.daySize) || fontSize))

    /**
     * Refit the widget to content changes and refresh its Moveable handles after layout.
     * @param {boolean} fitToContent - Whether to release persisted dimensions first.
     * @param {boolean} waitForFont - Whether to refresh once the selected font is ready.
     */
    const scheduleBoundsRefresh = useCallback((fitToContent = false, waitForFont = false) => {
        if (widgetBoundsFrame.current !== null) {
            cancelAnimationFrame(widgetBoundsFrame.current)
        }
        if (moveableBoundsFrame.current !== null) {
            cancelAnimationFrame(moveableBoundsFrame.current)
        }

        widgetBoundsFrame.current = requestAnimationFrame(() => {
            widgetBoundsFrame.current = null
            const manager = __.ui.widgetManager
            const widget = manager.getElementById(entity)

            if (fitToContent && widget) {
                widget.style.width = ''
                widget.style.height = ''
            }

            moveableBoundsFrame.current = requestAnimationFrame(() => {
                moveableBoundsFrame.current = null
                manager.getMoveable(entity)?.current?.updateRect?.()
            })

            if (waitForFont && document.fonts?.ready) {
                void document.fonts.ready.then(() => {
                    manager.getMoveable(entity)?.current?.updateRect?.()
                })
            }
        })
    }, [entity])

    useEffect(() => () => {
        if (widgetBoundsFrame.current !== null) {
            cancelAnimationFrame(widgetBoundsFrame.current)
        }
        if (moveableBoundsFrame.current !== null) {
            cancelAnimationFrame(moveableBoundsFrame.current)
        }
    }, [])

    /**
     * Persist one nested widget setting and update its Moveable measurements.
     * @param {string} path - Dot-separated configuration path.
     * @param {*} value - New setting value.
     */
    const updateValue = useCallback((path, value) => {
        if (!$configuration || (typeof value === 'number' && !Number.isFinite(value))) {
            return
        }

        if (!$configuration.elements) {
            $configuration.elements = {}
        }
        if (!$configuration.elements[entity]) {
            $configuration.elements[entity] = JSON.parse(JSON.stringify(element))
        }

        const keys = path.split('.')
        let current = $configuration.elements[entity]
        keys.slice(0, -1).forEach(key => {
            if (!current[key] || typeof current[key] !== 'object') {
                current[key] = {}
            }
            current = current[key]
        })
        current[keys[keys.length - 1]] = value

        if (path === 'size' && Number(current.daySize) > value) {
            current.daySize = value
        }
        if (path === 'daySize') {
            current.daySize = Math.min(fontSize, Math.max(8, Number(value)))
        }

        const fitToContent = [
            'date',
            'dateAlignment',
            'dateFormat',
            'daySize',
            'fontFamily',
            'hourFormat',
            'size',
        ].includes(path)
        scheduleBoundsRefresh(fitToContent, path === 'fontFamily')
    }, [$configuration, element, entity, fontSize, scheduleBoundsRefresh])

    /**
     * Resolve configured colors through Studio's shared widget color handling.
     * @param {Object} item - Color and opacity configuration.
     * @returns {string} CSS color value.
     */
    const getColor = useCallback(item => __.ui.ui.resolveItemColor(item, true), [])

    /**
     * Apply a widget typeface and keep the preview bounds synchronized.
     * @param {Event} event - Native Web Awesome select change event.
     */
    const handleFontChange = useCallback(event => {
        const selectedFont = String(event.target.value ?? 'System').replace(/_/g, ' ')
        updateValue('fontFamily', selectedFont)
    }, [updateValue])

    /**
     * Apply a bounded font size from the Web Awesome number input.
     * @param {Event} event - Native Web Awesome input event.
     */
    const handleSizeChange = useCallback(event => {
        const value = Number(event.target.value)
        if (Number.isFinite(value)) {
            updateValue('size', Math.min(144, Math.max(8, value)))
        }
    }, [updateValue])

    /**
     * Apply a day-number size no larger than the date's text size.
     * @param {Event} event - Native Web Awesome number input event.
     */
    const handleDaySizeChange = useCallback(event => {
        const value = Number(event.target.value)
        if (Number.isFinite(value)) {
            updateValue('daySize', Math.min(fontSize, Math.max(8, Math.round(value))))
        }
    }, [fontSize, updateValue])

    /**
     * Apply host rotation and persist the widget position when enabled.
     * @param {number|string} value - Requested rotation in degrees.
     * @returns {Promise<void>} Completion of the host transform update.
     */
    const applyRotation = useCallback(async value => {
        const parsedAngle = Number(value)
        const angle = Number.isFinite(parsedAngle) ? parsedAngle : 0
        setRotationOverride({source: positionRotation, value: angle})

        const manager = __.ui.widgetManager
        const target = manager.getElementById(entity)
        if (!target) {
            return
        }

        const transform = await manager.getTransform(target)
        await manager.setTransform(target, {...transform, rotate: angle})

        const config = manager.getWidgetConfig(entity)
        if (config?.persist) {
            await manager.saveWidgetPosition(entity, config)
        }
    }, [entity, positionRotation])

    return (
        <LGSScrollbars>
            <WaCard
                appearance="plain"
                orientation="vertical"
                className="lgs-widget-editor-controls-wrapper lgs-widget-editor-card dynamic-time-widget-editor"
            >
                <WaSelect
                    appearance="filled"
                    size="s"
                    label="Time format"
                    label-at-start
                    value={hourFormat}
                    onChange={event => updateValue('hourFormat', event.target.value)}
                >
                    <WaIcon slot="start" variant="regular" name="clock"/>
                    <WaOption value="24">24-hour</WaOption>
                    <WaOption value="12">12-hour (AM/PM)</WaOption>
                </WaSelect>

                {hasJourneyDate && (
                    <WaSwitch
                        label-at-start
                        width-auto
                        size="xs"
                        checked={element.date ?? false}
                        onInput={event => updateValue('date', event.target.checked)}
                    >
                        <span>Display date</span>
                    </WaSwitch>
                )}

                {hasJourneyDate && element.date && (
                    <>
                        <WaSelect
                            appearance="filled"
                            size="s"
                            label="Alignment"
                            label-at-start
                            value={dateAlignment}
                            onChange={event => updateValue('dateAlignment', event.target.value)}
                        >
                            <WaOption value="horizontal">Horizontal</WaOption>
                            <WaOption value="vertical">Vertical</WaOption>
                        </WaSelect>

                        <WaSelect
                            appearance="filled"
                            size="s"
                            label="Date format"
                            label-at-start
                            value={dateFormat}
                            onChange={event => updateValue('dateFormat', event.target.value)}
                        >
                            {DYNAMIC_TIME_DATE_FORMAT_OPTIONS.map(option => (
                                <WaOption key={option.value} value={option.value}>{option.label}</WaOption>
                            ))}
                        </WaSelect>

                        {dateAlignment === 'vertical' && (
                            <WaNumberInput
                                appearance="filled"
                                label="Day size"
                                label-at-start
                                className="half-width"
                                size="s"
                                type="number"
                                min={8}
                                max={fontSize}
                                step={1}
                                value={daySize}
                                onInput={handleDaySizeChange}
                            >
                                <WaIcon slot="start" variant="regular" name="text-size"/>
                            </WaNumberInput>
                        )}
                    </>
                )}

                <WaDivider/>

                <RotationElement
                    localRotation={localRotation}
                    applyRotation={applyRotation}
                    min={-180}
                    max={180}
                />

                <WaDivider/>

                <WaSelect
                    appearance="filled"
                    size="s"
                    label="Font"
                    label-at-start
                    value={fontFamily.replace(/\s/g, '_')}
                    onChange={handleFontChange}
                >
                    <WaIcon slot="start" variant="regular" name="font"/>
                    {WIDGET_FONT_FAMILIES.map(font => (
                        <WaOption key={font} value={font.replace(/\s/g, '_')}>
                            <span style={{fontFamily: font === 'System' ? WIDGET_SYSTEM_FONT_STACK : font}}>Typeface</span>
                        </WaOption>
                    ))}
                </WaSelect>

                <WaNumberInput
                    appearance="filled"
                    label="Text size"
                    label-at-start
                    className="half-width"
                    size="s"
                    type="number"
                    min={8}
                    max={144}
                    step={1}
                    value={fontSize}
                    onInput={handleSizeChange}
                >
                    <WaIcon slot="start" variant="regular" name="text-size"/>
                </WaNumberInput>

                <ColorElement
                    label="Text color"
                    path="text"
                    part={element.text ?? {color: '#ffffff', opacity: 1}}
                    swatches={swatches}
                    getColor={getColor}
                    updateValue={updateValue}
                />

                <WaDivider/>

                <BackgroundElement
                    element={element}
                    swatches={swatches}
                    getColor={getColor}
                    updateValue={updateValue}
                />

                <BorderElement
                    element={element}
                    swatches={swatches}
                    getColor={getColor}
                    updateValue={updateValue}
                    moveableId={entity}
                />
            </WaCard>
        </LGSScrollbars>
    )
}
