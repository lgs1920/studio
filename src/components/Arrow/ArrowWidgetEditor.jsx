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
 * Last modified: 2026-12-17
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import { ARROW_DEFAULT_ELEMENT } from '@Components/Arrow/ArrowSvg'
import { ARROW_WIDGET } from '@Core/constants'
import { LGSScrollbars } from '@Components/MainUI/LGSScrollbars'
import { WaCard, WaColorPicker, WaDivider, WaOption, WaSelect, WaSlider } from '@awesome.me/webawesome/dist/react'
import { useCallback } from 'react'
import { useOptionalSnapshot } from '@Utils/ValtioUtils'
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
    const swatches = useOptionalSnapshot(lgs.settings.swatches, {list: []}).list.join(';')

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

    if (!entity) {
        return null
    }

    return (
        <LGSScrollbars>
            <WaCard appearance="plain" className="lgs-widget-editor lgs-widget-editor-card arrow-widget-editor">
                <section className="arrow-widget-editor-section">
                    <h3>Arrowheads</h3>
                    <div className="arrow-widget-editor-selects">
                        <WaSelect label="Start arrowhead" label-at-start appearance="filled" size="s"
                            value={element.startCap ?? ARROW_DEFAULT_ELEMENT.startCap}
                            onInput={createInputHandler('startCap')}
                        >
                            <WaOption value="none">None</WaOption>
                            <WaOption value="arrow">Arrow</WaOption>
                        </WaSelect>
                        <WaSelect label="End arrowhead" label-at-start appearance="filled" size="s"
                            value={element.endCap ?? ARROW_DEFAULT_ELEMENT.endCap}
                            onInput={createInputHandler('endCap')}
                        >
                            <WaOption value="none">None</WaOption>
                            <WaOption value="arrow">Arrow</WaOption>
                        </WaSelect>
                        <WaSelect label="Arrowhead fill" label-at-start appearance="filled" size="s"
                            value={element.headFillStyle ?? ARROW_DEFAULT_ELEMENT.headFillStyle}
                            onInput={createInputHandler('headFillStyle')}
                        >
                            <WaOption value="transparent">Transparent</WaOption>
                            <WaOption value="solid">Solid</WaOption>
                            <WaOption value="gradient">Gradient</WaOption>
                        </WaSelect>
                    </div>
                    {element.headFillStyle !== 'transparent' && (
                        <div className="arrow-widget-editor-colors">
                            <div className="arrow-widget-editor-color-field">
                                <span aria-hidden="true">Arrowhead color</span>
                                <WaColorPicker label="Arrowhead color" size="s" swatches={swatches}
                                    value={element.headFillColor ?? ARROW_DEFAULT_ELEMENT.headFillColor}
                                    onInput={createInputHandler('headFillColor')}
                                />
                            </div>
                            {element.headFillStyle === 'gradient' && (
                                <div className="arrow-widget-editor-color-field">
                                    <span aria-hidden="true">Gradient end</span>
                                    <WaColorPicker label="Gradient end" size="s" swatches={swatches}
                                        value={element.headGradientEnd ?? ARROW_DEFAULT_ELEMENT.headGradientEnd}
                                        onInput={createInputHandler('headGradientEnd')}
                                    />
                                </div>
                            )}
                        </div>
                    )}
                </section>

                <WaDivider/>

                <section className="arrow-widget-editor-section">
                    <h3>Shaft and shape</h3>
                    <div className="arrow-widget-editor-colors">
                        <div className="arrow-widget-editor-color-field">
                            <span aria-hidden="true">Shaft color</span>
                            <WaColorPicker label="Shaft color" size="s" swatches={swatches}
                                value={element.strokeColor ?? ARROW_DEFAULT_ELEMENT.strokeColor}
                                onInput={createInputHandler('strokeColor')}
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
                    <WaSlider label="Tip roundness" label-at-start size="s" min="0" max="10" step="1"
                        value={element.tipRoundness ?? ARROW_DEFAULT_ELEMENT.tipRoundness}
                        valueFormatter={formatPixelValue}
                        withTooltip placement="top"
                        onInput={createInputHandler('tipRoundness')}
                    />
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
