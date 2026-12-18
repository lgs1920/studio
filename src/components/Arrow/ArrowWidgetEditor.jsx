/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: ArrowWidgetEditor.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-17
 * Last modified: 2026-12-18
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import { ARROW_DEFAULT_ELEMENT } from '@Components/Arrow/ArrowSvg'
import { UI_ACTIONS } from '@Core/ui/metadata/uiActionCatalog'
import { ARROW_WIDGET } from '@Core/constants'
import { LGSScrollbars } from '@Components/MainUI/LGSScrollbars'
import { WaCard, WaColorPicker, WaDivider, WaOption, WaSelect, WaSlider, WaSwitch } from '@awesome.me/webawesome/dist/react'
import { useCallback, useEffect } from 'react'
import { useOptionalSnapshot } from '@Utils/ValtioUtils'
import { useSnapshot } from 'valtio'
import './style.css'

const ARROW_WIDGET_CONFIGURATION_FALLBACK = {default: ARROW_DEFAULT_ELEMENT, user: null, elements: {}}

/**
 * Format a pixel value for the slider tooltip.
 * @param {number|string} value - Slider value.
 * @returns {string} Pixel value with unit.
 */
const formatPixelValue = value => `${Math.round(Number(value))} px`

/**
 * Format an opacity value for the slider tooltip.
 * @param {number|string} value - Slider value in the range from zero to one.
 * @returns {string} Opacity as a percentage.
 */
const formatOpacityValue = value => `${Math.round(Number(value) * 100)}%`

/**
 * Format a fractional taper value as a percentage.
 * @param {number|string} value - Taper ratio between zero and one.
 * @returns {string} Taper value as a percentage.
 */
const formatPercentValue = value => `${Math.round(Number(value) * 100)}%`

/**
 * Edit the visual properties of one saved arrow widget.
 * @param {Object} props - Widget editor properties.
 * @param {string} props.entity - Unique widget instance identifier.
 * @returns {import('react').ReactElement|null} Arrow appearance controls.
 */
export const ArrowWidgetEditor = ({entity}) => {
    const $configuration = lgs.settings.widgets?.[ARROW_WIDGET]?.configuration
    const configuration = useOptionalSnapshot($configuration, ARROW_WIDGET_CONFIGURATION_FALLBACK)
    const element = configuration.elements?.[entity]
                     ?? configuration.user
                     ?? configuration.default
                     ?? ARROW_DEFAULT_ELEMENT
    const shaftType = element.shaftType ?? ARROW_DEFAULT_ELEMENT.shaftType
    const startCap = element.startCap ?? ARROW_DEFAULT_ELEMENT.startCap
    const endCap = element.endCap ?? ARROW_DEFAULT_ELEMENT.endCap
    const fillStyle = element.fillStyle ?? element.headFillStyle ?? ARROW_DEFAULT_ELEMENT.fillStyle
    const showFillColors = shaftType !== 'line'
        || ['arrow', 'circle'].includes(startCap)
        || ['arrow', 'circle'].includes(endCap)
    const swatches = useOptionalSnapshot(lgs.settings.swatches, {list: []}).list.join(';')
    const $widget = lgs.stores.ui.widget
    const widget = useSnapshot($widget)
    const isPathEditing = widget.current?.id === entity && widget.current?.pathEditing === true

    /**
     * Save an appearance value on this arrow instance without changing shared presets.
     * @param {string} key - Configuration key to update.
     * @param {string|number} value - New setting value.
     * @returns {void}
     */
    const updateValue = useCallback((key, value) => {
        if (!$configuration || !entity) {
            return
        }

        if (!$configuration.elements) {
            $configuration.elements = {}
        }

        if (!$configuration.elements[entity]) {
            $configuration.elements[entity] = JSON.parse(JSON.stringify(element))
        }

        $configuration.elements[entity][key] = value
    }, [$configuration, element, entity])

    /**
     * Create a WebAwesome input handler for one arrow configuration field.
     * @param {string} key - Configuration field to update.
     * @returns {(event: Event) => void} Input event handler.
     */
    const createInputHandler = useCallback(key => event => {
        const rawValue = event.target.value
        const isNumber = typeof ARROW_DEFAULT_ELEMENT[key] === 'number'
        const value = isNumber ? Number(rawValue) : rawValue

        if (isNumber && !Number.isFinite(value)) {
            return
        }

        updateValue(key, value)
    }, [updateValue])

    /**
     * Toggle direct curve point editing for this selected arrow.
     * @param {Event} event - WebAwesome switch input event.
     * @returns {void}
     */
    const handlePathEditingChange = useCallback((event) => {
        const pathEditing = event.target.checked === true
        $widget.current = {
            ...($widget.current ?? {}),
            id: entity,
            pathEditing,
        }
    }, [$widget, entity])

    useEffect(() => () => {
        if ($widget.current?.id === entity && $widget.current?.pathEditing === true) {
            $widget.current = {...$widget.current, pathEditing: false}
        }
    }, [$widget, entity])

    if (!entity) {
        return null
    }

    return (
        <LGSScrollbars>
            <WaCard appearance="plain" className="lgs-widget-editor lgs-widget-editor-card arrow-widget-editor">
                <section className="arrow-widget-editor-section">
                    <h3>Path</h3>
                    <WaSwitch
                        className="lgs-widget-no-drag"
                        label-at-start
                        width-auto
                        size="s"
                        checked={isPathEditing}
                        onInput={handlePathEditingChange}
                    >
                        <span>{UI_ACTIONS.editArrowPath.label}</span>
                    </WaSwitch>
                    <p className="arrow-widget-editor-hint">
                        Drag the shaft to add a curve point. Drag points to reshape it; repeat to create loops and arcs.
                    </p>
                </section>

                <WaDivider/>

                <section className="arrow-widget-editor-section">
                    <h3>Arrowheads</h3>
                    <div className="arrow-widget-editor-selects">
                        <WaSelect label="Start arrowhead" label-at-start appearance="filled" size="s"
                            value={element.startCap ?? ARROW_DEFAULT_ELEMENT.startCap}
                            onInput={createInputHandler('startCap')}
                        >
                            <WaOption value="none">None</WaOption>
                            <WaOption value="arrow">Arrow</WaOption>
                            <WaOption value="circle">Circle</WaOption>
                            <WaOption value="bar">Bar</WaOption>
                        </WaSelect>
                        <WaSelect label="End arrowhead" label-at-start appearance="filled" size="s"
                            value={element.endCap ?? ARROW_DEFAULT_ELEMENT.endCap}
                            onInput={createInputHandler('endCap')}
                        >
                            <WaOption value="none">None</WaOption>
                            <WaOption value="arrow">Arrow</WaOption>
                            <WaOption value="circle">Circle</WaOption>
                            <WaOption value="bar">Bar</WaOption>
                        </WaSelect>
                        <WaSelect label="Fill" label-at-start appearance="filled" size="s"
                            value={fillStyle}
                            onInput={createInputHandler('fillStyle')}
                        >
                            <WaOption value="transparent">Transparent</WaOption>
                            <WaOption value="solid">Solid</WaOption>
                            <WaOption value="gradient">Gradient</WaOption>
                        </WaSelect>
                    </div>
                    {fillStyle !== 'transparent' && showFillColors && (
                        <div className="arrow-widget-editor-colors">
                            <div className="arrow-widget-editor-color-field">
                                <span aria-hidden="true">Fill color</span>
                                <WaColorPicker label="Fill color" size="s" swatches={swatches}
                                    value={element.fillColor ?? element.headFillColor ?? ARROW_DEFAULT_ELEMENT.fillColor}
                                    onInput={createInputHandler('fillColor')}
                                />
                            </div>
                            {fillStyle === 'gradient' && (
                                <div className="arrow-widget-editor-color-field">
                                    <span aria-hidden="true">Gradient end</span>
                                    <WaColorPicker label="Gradient end" size="s" swatches={swatches}
                                        value={element.gradientEnd ?? element.headGradientEnd ?? ARROW_DEFAULT_ELEMENT.gradientEnd}
                                        onInput={createInputHandler('gradientEnd')}
                                    />
                                </div>
                            )}
                        </div>
                    )}
                </section>

                <WaDivider/>

                <section className="arrow-widget-editor-section">
                    <h3>Shaft and shape</h3>
                    <WaSelect label="Shaft type" label-at-start appearance="filled" size="s"
                        value={shaftType}
                        onInput={createInputHandler('shaftType')}
                    >
                        <WaOption value="line">Line</WaOption>
                        <WaOption value="surface">Constant-width surface</WaOption>
                        <WaOption value="tapered">Tapered surface</WaOption>
                    </WaSelect>
                    <div className="arrow-widget-editor-colors">
                        <div className="arrow-widget-editor-color-field">
                            <span aria-hidden="true">Shaft color</span>
                            <WaColorPicker label="Shaft color" size="s" swatches={swatches}
                                value={element.shaftColor ?? element.strokeColor ?? ARROW_DEFAULT_ELEMENT.shaftColor}
                                onInput={createInputHandler('shaftColor')}
                            />
                        </div>
                        <WaSelect label="Shaft ends" label-at-start appearance="filled" size="s"
                            value={element.lineCap ?? ARROW_DEFAULT_ELEMENT.lineCap}
                            onInput={createInputHandler('lineCap')}
                        >
                            <WaOption value="round">Rounded</WaOption>
                            <WaOption value="square">Square</WaOption>
                        </WaSelect>
                    </div>
                    <div className="arrow-widget-editor-colors">
                        <div className="arrow-widget-editor-color-field">
                            <span aria-hidden="true">Shared border</span>
                            <WaColorPicker label="Shared border" size="s" swatches={swatches}
                                value={element.borderColor ?? element.outlineColor ?? ARROW_DEFAULT_ELEMENT.borderColor}
                                onInput={createInputHandler('borderColor')}
                            />
                        </div>
                        <WaSlider label="Border width" label-at-start size="s" min="0" max="4" step="0.5"
                            value={element.borderWidth ?? element.outlineWidth ?? ARROW_DEFAULT_ELEMENT.borderWidth}
                            valueFormatter={formatPixelValue}
                            withTooltip placement="top"
                            onInput={createInputHandler('borderWidth')}
                        />
                    </div>
                    <WaSlider label="Shaft width" label-at-start size="s" min="1" max="12" step="1"
                        value={element.strokeWidth ?? ARROW_DEFAULT_ELEMENT.strokeWidth}
                        valueFormatter={formatPixelValue}
                        withTooltip placement="top"
                        onInput={createInputHandler('strokeWidth')}
                    />
                    <WaSlider label="Arrowhead length" label-at-start size="s" min="8" max="80" step="1"
                        value={element.headLength ?? ARROW_DEFAULT_ELEMENT.headLength}
                        valueFormatter={formatPixelValue}
                        withTooltip placement="top"
                        onInput={createInputHandler('headLength')}
                    />
                    <WaSlider label="Arrowhead width" label-at-start size="s" min="8" max="52" step="1"
                        value={element.headWidth ?? ARROW_DEFAULT_ELEMENT.headWidth}
                        valueFormatter={formatPixelValue}
                        withTooltip placement="top"
                        onInput={createInputHandler('headWidth')}
                    />
                    {shaftType === 'tapered' && (
                        <WaSlider label="Taper start width" label-at-start size="s" min="0.1" max="1" step="0.05"
                            value={element.taperStartRatio ?? ARROW_DEFAULT_ELEMENT.taperStartRatio}
                            valueFormatter={formatPercentValue}
                            withTooltip placement="top"
                            onInput={createInputHandler('taperStartRatio')}
                        />
                    )}
                    {(startCap === 'arrow' || endCap === 'arrow') && (
                        <WaSlider label="Arrow tip radius" label-at-start size="s" min="0" max="10" step="1"
                            value={element.tipRoundness ?? ARROW_DEFAULT_ELEMENT.tipRoundness}
                            valueFormatter={formatPixelValue}
                            withTooltip placement="top"
                            onInput={createInputHandler('tipRoundness')}
                        />
                    )}
                    <WaSlider label="Opacity" label-at-start size="s" min="0" max="1" step="0.05"
                        value={element.opacity ?? ARROW_DEFAULT_ELEMENT.opacity}
                        valueFormatter={formatOpacityValue}
                        withTooltip placement="top"
                        onInput={createInputHandler('opacity')}
                    />
                </section>
            </WaCard>
        </LGSScrollbars>
    )
}
