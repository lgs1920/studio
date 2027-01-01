/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: CloudControls.jsx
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

import {
    CELESTIAL_ELEVATION, CLOUD_AURORA_COLOR_MODES, CLOUD_KINDS, CLOUD_MOON_PHASES, CLOUD_QUALITY,
    CLOUD_SCENES, MAX_ACTIVE_CLOUD_LAYERS, MAX_TOTAL_CLOUD_LAYERS, SOLAR_FIELDS, SUN_ELEVATION,
    CLOUD_SUN_EFFECT_MODES, CLOUD_SUNSET_TONES, CLOUD_WIND_DIRECTIONS,
    makeCloudLayer, makeCloudScene,
    nextCloudLayerSeed, normalizeCloudWindDirection, solarPositionForMode, sortCloudLayersByBase,
} from '@Core/ui/clouds/CloudState'
import { resolveCloudControlUnits } from '@Core/ui/clouds/CloudControlUnits'
import { UI_ACTIONS, UI_ICONS, UI_LABELS } from '@Core/ui/metadata/uiActionCatalog'
import { INTERNATIONAL } from '@Utils/UnitUtils'
import {LGS1920_ICON_LIBRARY} from '@Utils/useWebAwesomeKits'
import {
    WaBadge, WaButton, WaCallout, WaCard, WaCarousel, WaCarouselItem, WaDivider, WaIcon, WaOption, WaSelect, WaSlider,
    WaSwitch, WaTab, WaTabGroup, WaTabPanel, WaTooltip,
} from '@awesome.me/webawesome/dist/react'
import { useEffect, useId, useState } from 'react'

/** Local NOAA thumbnails keyed by the cloud-kind identifiers used by the simulator. */
const CLOUD_KIND_IMAGES = Object.freeze({
    cumulus: '/assets/images/clouds/cumulus.webp',
    stratocumulus: '/assets/images/clouds/stratocumulus.webp',
    stratus: '/assets/images/clouds/stratus.webp',
    altocumulus: '/assets/images/clouds/altocumulus.webp',
    cirrus: '/assets/images/clouds/cirrus.webp',
    cumulonimbus: '/assets/images/clouds/cumulonimbus.webp',
})

/** Réglages d'une couche nuageuse et échelles de leurs valeurs stockées. */
const CLOUD_LAYER_FIELDS = Object.freeze([
    {key: 'base', label: 'Base altitude', minimum: 0, maximum: 18000, step: 50, unit: 'm', scale: 1},
    {key: 'thickness', label: 'Layer thickness', minimum: 100, maximum: 16000, step: 50, unit: 'm', scale: 1},
    {key: 'coverage', label: 'Cloud coverage', minimum: 0, maximum: 100, step: 5, unit: '%', scale: 100},
    {key: 'density', label: 'Density', minimum: 0, maximum: 150, step: 5, unit: '%', scale: 100},
    {key: 'scale', label: 'Cloud size', minimum: 30, maximum: 400, step: 5, unit: '%', scale: 100},
    {key: 'erosion', label: 'Edge erosion', minimum: 0, maximum: 80, step: 5, unit: '%', scale: 100},
    {key: 'windSpeed', label: 'Wind speed', minimum: 0, maximum: 60, step: 1, unit: 'm/s', scale: 1},
    {key: 'shear', label: 'Wind shear', minimum: 0, maximum: 100, step: 5, unit: '%', scale: 100},
])

/** Lire la valeur sélectionnée dans un événement de formulaire Web Awesome. */
const getCloudControlValue = event => event?.detail?.value ?? event?.target?.value

/** Return the Web Awesome properties for one Moon phase icon. */
const getMoonPhaseIconProps = phase => ({
    name: phase.icon,
    variant: 'regular',
    ...(phase.key === 'auto' ? {} : {library: LGS1920_ICON_LIBRARY}),
})

/** Read one finite numeric value from a cloud control event. */
const getCloudNumberPatch = (event, key, scale = 1) => {
    const rawValue = getCloudControlValue(event)
    if (rawValue === '' || rawValue === null || rawValue === undefined || !Number.isFinite(Number(rawValue))) {
        return null
    }

    return {[key]: Number(rawValue) / scale}
}

/** Format a cloud-control value with its unit. */
const formatCloudValue = (value, unit) => {
    const formatted = new Intl.NumberFormat('en-US', {maximumFractionDigits: 2}).format(Number(value) || 0)
    if (!unit) {
        return formatted
    }

    if (unit === '%') {
        return `${formatted}%`
    }

    return unit === '°' ? `${formatted}${unit}` : `${formatted} ${unit}`
}

/** Give Web Awesome loop clones independent IDs and tooltip targets. */
const synchronizeCloudCarouselClones = carousel => {
    const clonedSlides = carousel.querySelectorAll('wa-carousel-item[data-clone]')

    clonedSlides.forEach(slide => {
        const cloneIndex = slide.getAttribute('data-clone')
        const elementsWithId = slide.querySelectorAll('[id]')

        elementsWithId.forEach(element => {
            const originalId = element.dataset.cloudCarouselOriginalId ?? element.id
            element.dataset.cloudCarouselOriginalId = originalId
            element.id = originalId + '-carousel-clone-' + cloneIndex
        })

        const card = slide.querySelector('.cloud-kind-card')
        const tooltip = slide.querySelector('wa-tooltip')
        if (!card || !tooltip) {
            return
        }

        const originalTooltipId = tooltip.dataset.cloudCarouselOriginalId
        const labelledBy = (card.getAttribute('aria-labelledby') ?? '')
            .split(/\s+/)
            .filter(labelId => labelId && labelId !== originalTooltipId)
        if (labelledBy.length > 0) {
            card.setAttribute('aria-labelledby', labelledBy.join(' '))
        } else {
            card.removeAttribute('aria-labelledby')
        }

        if (tooltip.getAttribute('for') !== card.id) {
            tooltip.setAttribute('for', card.id)
        }
    })
}

/** Render a Web Awesome slider for a cloud simulation setting. */
const CloudSlider = ({
    label, value, minimum, maximum, step, unit, onInput, onChange, onCancelInput, disabled = false,
}) => {
    /** Cancel a temporary preview when Escape restores the current setting. */
    const handleKeyDown = event => {
        if (event.key === 'Escape') {
            onCancelInput?.()
        }
    }

    return (
        <WaSlider
            className="weather-settings-slider"
            label-at-start
            size="s"
            min={minimum}
            max={maximum}
            step={step}
            value={value}
            disabled={disabled}
            withTooltip
            tooltipPlacement="top"
            valueFormatter={sliderValue => formatCloudValue(sliderValue, unit)}
            onInput={onInput}
            onChange={onChange}
            onBlur={onCancelInput}
            onPointerCancel={onCancelInput}
            onKeyDown={handleKeyDown}
        >
            <span slot="label">{label}</span>
        </WaSlider>
    )
}

/** Render a light-mode switch with its visible label inside the control. */
const CloudLightModeSwitch = ({label, checked, disabled, onChange, fullWidth = false}) => {
    const switchProps = {
        className: 'cloud-light-section-switch',
        size: 'xs',
        checked,
        disabled,
        onChange,
    }

    return fullWidth ? (
        <WaSwitch {...switchProps} label-at-start>
            {label}
        </WaSwitch>
    ) : (
        <WaSwitch {...switchProps} label-at-start width-auto>
            {label}
        </WaSwitch>
    )
}

/** Render an accessible Web Awesome icon button with its matching tooltip. */
const CloudActionButton = ({
    id, label, icon, onClick, disabled = false, variant = 'neutral', appearance = 'plain', tooltipLabel = label,
    showTooltip = true, cloudKind, cloudAction,
}) => (
    <>
        <WaButton
            id={id}
            className="cloud-action-button"
            size="xs"
            appearance={appearance}
            variant={variant}
            aria-label={label}
            disabled={disabled}
            draggable={false}
            data-cloud-kind={cloudKind}
            data-cloud-action={cloudAction}
            onClick={onClick}
        >
            <WaIcon {...icon} aria-hidden="true"/>
        </WaButton>
        {showTooltip && <WaTooltip for={id} placement="top">{tooltipLabel}</WaTooltip>}
    </>
)

/** Render cloud simulator settings in the weather drawer. */
export const CloudControls = ({cloud, onInput, onUpdate, onCancelInput, unitSystem = INTERNATIONAL}) => {
    const [selectedLayerId, setSelectedLayerId] = useState(sortCloudLayersByBase(cloud.layers)[0]?.id ?? '')
    const [layerLimitMessage, setLayerLimitMessage] = useState('')
    const tooltipIdPrefix = 'cloud-controls-' + useId().replace(/[^a-zA-Z0-9_-]/g, '')
    const layers = sortCloudLayersByBase(cloud.layers)
    const activeLayerCount = layers.filter(layer => layer.enabled).length
    const selectedLayer = layers.find(layer => layer.id === selectedLayerId) ?? layers[0]
    const selectedLayerIndex = layers.findIndex(layer => layer.id === selectedLayer?.id)
    const selectedCloudKind = selectedLayer ? CLOUD_KINDS[selectedLayer.kind] : null
    const selectedLayerVisibilityAction = selectedLayer
        ? (selectedLayer.enabled ? UI_ACTIONS.hide : UI_ACTIONS.show)
        : null
    const selectedLayerVisibilityLabel = selectedLayer && selectedCloudKind
        ? selectedLayerVisibilityAction.label + ' ' + selectedCloudKind.label + ' layer ' + (selectedLayerIndex + 1)
        : ''
    const selectedLayerRemoveLabel = selectedLayer && selectedCloudKind
        ? UI_ACTIONS.removeCloudLayer.label + ': ' + selectedCloudKind.label + ' layer ' + (selectedLayerIndex + 1)
        : ''
    const selectedLayerCloneLabel = selectedLayer && selectedCloudKind
        ? UI_ACTIONS.cloneCloudLayer.label + ': ' + selectedCloudKind.label + ' layer ' + (selectedLayerIndex + 1)
        : UI_ACTIONS.cloneCloudLayer.label
    const selectedWindDirection = selectedLayer ? normalizeCloudWindDirection(selectedLayer.windDirection) : 0
    const selectedWindArrowRotation = (selectedWindDirection + 180) % 360

    /** Build a unique tooltip target identifier for one rendered cloud action. */
    const getActionId = (entityId, action) => {
        const safeEntityId = String(entityId).replace(/[^a-zA-Z0-9_-]/g, '-')
        return tooltipIdPrefix + '-' + safeEntityId + '-' + action
    }

    /** Build a full cloud update for the selected layer. */
    const getLayerUpdate = patch => {
        if (!selectedLayer) {
            return null
        }

        return {
            scene: 'custom',
            layers: sortCloudLayersByBase(layers.map(layer => layer.id === selectedLayer.id
                ? {...layer, ...patch, id: layer.id}
                : layer)),
        }
    }

    /** Apply a setting update to the selected cloud layer. */
    const updateLayer = (patch, apply = onUpdate) => {
        const cloudPatch = getLayerUpdate(patch)
        if (cloudPatch) {
            apply?.(cloudPatch)
        }
    }

    /** Preview a setting update to the selected cloud layer. */
    const previewLayer = patch => updateLayer(patch, onInput)

    /** Preview a numeric cloud setting while the slider is moving. */
    const previewSetting = (key, scale = 1) => event => {
        const patch = getCloudNumberPatch(event, key, scale)
        if (!patch) {
            onCancelInput?.()
            return
        }

        onInput?.(patch)
    }

    /** Commit a numeric cloud setting after slider interaction. */
    const setNumericSetting = (key, scale = 1) => event => {
        const patch = getCloudNumberPatch(event, key, scale)
        if (!patch) {
            onCancelInput?.()
            return
        }

        onUpdate(patch)
    }

    /** Appliquer une nouvelle valeur à la couche nuageuse sélectionnée. */
    const setLayerValue = (key, scale = 1, apply = updateLayer) => event => {
        const patch = getCloudNumberPatch(event, key, scale)
        if (!patch) {
            onCancelInput?.()
            return
        }

        apply(patch)
    }

    /** Add one cloud layer when the simulator still has capacity. */
    const addLayer = kind => {
        if (!Object.hasOwn(CLOUD_KINDS, kind)) {
            return
        }
        if (layers.length >= MAX_TOTAL_CLOUD_LAYERS) {
            setLayerLimitMessage(`This scene already has the maximum of ${MAX_TOTAL_CLOUD_LAYERS} layers. Remove one before adding another.`)
            return
        }

        const seed = nextCloudLayerSeed(layers)
        const layer = makeCloudLayer(kind, seed)
        layer.enabled = activeLayerCount < MAX_ACTIVE_CLOUD_LAYERS
        setLayerLimitMessage(layer.enabled
            ? ''
            : `This scene already shows ${MAX_ACTIVE_CLOUD_LAYERS} layers. The new layer was added hidden; hide one layer to show it.`)
        onUpdate({scene: 'custom', layers: sortCloudLayersByBase([...layers, layer])})
        setSelectedLayerId(layer.id)
    }

    /** Duplicate the selected cloud layer with a unique seed and select the clone. */
    const cloneSelectedLayer = () => {
        if (!selectedLayer) {
            return
        }
        if (layers.length >= MAX_TOTAL_CLOUD_LAYERS) {
            setLayerLimitMessage(`This scene already has the maximum of ${MAX_TOTAL_CLOUD_LAYERS} layers. Remove one before adding another.`)
            return
        }

        const seed = nextCloudLayerSeed(layers)
        const enabled = selectedLayer.enabled && activeLayerCount < MAX_ACTIVE_CLOUD_LAYERS
        const layer = {
            ...selectedLayer,
            id: `layer-${seed}`,
            seed,
            enabled,
        }
        setLayerLimitMessage(selectedLayer.enabled && !enabled
            ? `This scene already shows ${MAX_ACTIVE_CLOUD_LAYERS} layers. The duplicate was added hidden; hide one layer to show it.`
            : '')
        onUpdate({scene: 'custom', layers: sortCloudLayersByBase([...layers, layer])})
        setSelectedLayerId(layer.id)
    }

    /** Remove one layer and keep the nearest remaining layer selected. */
    const removeLayer = layerId => {
        const removedIndex = layers.findIndex(candidate => candidate.id === layerId)
        if (removedIndex < 0) {
            return
        }

        const remainingLayers = sortCloudLayersByBase(layers.filter(candidate => candidate.id !== layerId))
        setLayerLimitMessage('')
        onUpdate({scene: 'custom', layers: remainingLayers})
        const nextIndex = Math.min(removedIndex, remainingLayers.length - 1)
        const nextLayerId = remainingLayers[nextIndex]?.id ?? ''
        setSelectedLayerId(currentId => currentId === layerId ? nextLayerId : currentId)
    }

    /** Remove one occurrence of a cloud kind, preferring its selected layer. */
    const removeCloudKind = kind => {
        const matchingLayers = layers.filter(layer => layer.kind === kind)
        const layer = matchingLayers.find(candidate => candidate.id === selectedLayer?.id) ?? matchingLayers[0]
        if (layer) {
            removeLayer(layer.id)
        }
    }

    /** Rebind tooltips when the pointer or keyboard reaches a loop-cloned thumbnail. */
    const handleCloudGalleryInteraction = event => {
        const carousel = event.currentTarget
        synchronizeCloudCarouselClones(carousel)

        const target = event.target instanceof Element ? event.target : null
        const card = target?.closest('.cloud-kind-card')
        const tooltip = card?.querySelector('wa-tooltip')
        if (card?.id.includes('-carousel-clone-')) {
            tooltip?.show?.()
        }
    }

    /** Handle cloud actions from both React slides and Web Awesome loop clones. */
    const handleCloudGalleryClick = event => {
        synchronizeCloudCarouselClones(event.currentTarget)
        const target = event.target instanceof Element ? event.target : null
        const actionButton = target?.closest('[data-cloud-kind][data-cloud-action]')
        if (!actionButton || !event.currentTarget.contains(actionButton)) {
            return
        }

        if (actionButton.dataset.cloudAction === 'add') {
            addLayer(actionButton.dataset.cloudKind)
        } else if (actionButton.dataset.cloudAction === 'remove') {
            removeCloudKind(actionButton.dataset.cloudKind)
        }
    }

    /** Toggle the visibility of one cloud layer without changing the selection. */
    const toggleLayerVisibility = layerId => {
        const layer = layers.find(candidate => candidate.id === layerId)
        if (!layer) {
            return
        }
        if (!layer.enabled && activeLayerCount >= MAX_ACTIVE_CLOUD_LAYERS) {
            setLayerLimitMessage(`You can show up to ${MAX_ACTIVE_CLOUD_LAYERS} layers at once. Hide one before showing another.`)
            return
        }

        setLayerLimitMessage('')

        onUpdate({
            scene: 'custom',
            layers: sortCloudLayersByBase(layers.map(candidate => candidate.id === layerId
                ? {...candidate, enabled: !candidate.enabled}
                : candidate)),
        })
    }

    /** Appliquer un préréglage tout en conservant le rendu et l'animation. */
    const setScene = event => {
        const sceneName = getCloudControlValue(event)
        if (!Object.hasOwn(CLOUD_SCENES, sceneName)) {
            return
        }

        const scene = makeCloudScene(sceneName)
        setLayerLimitMessage('')
        onUpdate({scene: scene.scene, layers: sortCloudLayersByBase(scene.layers)})
        setSelectedLayerId(sortCloudLayersByBase(scene.layers)[0]?.id ?? '')
    }

    /** Enregistrer un réglage général du rendu des nuages. */
    const setSetting = (key, value) => onUpdate({[key]: value})

    return (
        <div className="weather-settings-content cloud-settings-content">
            <WaCard className="weather-settings-card" appearance="plain">
                <div className="weather-settings-controls">
                    <WaSelect
                        label="Cloud scene"
                        label-at-start
                        value={cloud.scene}
                        onChange={setScene}
                    >
                        {cloud.scene === 'custom' && <WaOption value="custom">Custom</WaOption>}
                        {Object.entries(CLOUD_SCENES).map(([sceneName, scene]) => (
                            <WaOption key={sceneName} value={sceneName}>{scene.label}</WaOption>
                        ))}
                    </WaSelect>
                    <WaSelect
                        label="Render quality"
                        label-at-start
                        value={cloud.quality}
                        onChange={event => setSetting('quality', getCloudControlValue(event))}
                    >
                        {Object.entries(CLOUD_QUALITY).map(([qualityName, quality]) => (
                            <WaOption key={qualityName} value={qualityName}>{quality.label}</WaOption>
                        ))}
                    </WaSelect>
                    <WaSwitch
                        size="xs"
                        label-at-start
                        checked={cloud.playing}
                        onChange={event => setSetting('playing', event?.target?.checked === true)}
                    >
                        {UI_ACTIONS.animateClouds.label}
                    </WaSwitch>
                    <CloudSlider
                        label="Animation speed"
                        value={cloud.speed}
                        minimum={0}
                        maximum={30}
                        step={0.25}
                        unit="×"
                        onInput={previewSetting('speed')}
                        onChange={setNumericSetting('speed')}
                        onCancelInput={onCancelInput}
                    />
                    <WaSwitch
                        size="xs"
                        label-at-start
                        checked={cloud.shadows}
                        onChange={event => setSetting('shadows', event?.target?.checked === true)}
                    >
                        {UI_ACTIONS.enableCloudShadows.label}
                    </WaSwitch>
                </div>
            </WaCard>

            <WaDivider className="weather-settings-divider"/>

            <WaCard className="weather-settings-card" appearance="plain">
                <div className="weather-settings-controls">
                    <section className="cloud-layer-list-panel" aria-labelledby="cloud-layer-choices-title">
                        <h4 className="cloud-layer-panel-title" id="cloud-layer-choices-title">Cloud types</h4>
                        <WaCarousel
                            className="cloud-kind-gallery"
                            onClick={handleCloudGalleryClick}
                            onMouseOver={handleCloudGalleryInteraction}
                            onFocusCapture={handleCloudGalleryInteraction}
                            orientation="horizontal"
                            navigation
                            loop
                            slides-per-page="3"
                            slides-per-move="1"
                            aria-labelledby="cloud-layer-choices-title"
                        >
                            {Object.entries(CLOUD_KINDS).map(([kind, cloudKind]) => {
                                const kindLayers = layers.filter(layer => layer.kind === kind)
                                const kindLayerCount = kindLayers.filter(layer => layer.enabled).length
                                const addLabel = UI_ACTIONS.addCloudLayer.label + ': ' + cloudKind.label
                                const removeLabel = UI_ACTIONS.removeCloudLayer.label + ': ' + cloudKind.label
                                const thumbnailId = getActionId(kind, 'thumbnail')

                                return (
                                    <WaCarouselItem className="cloud-kind-slide" key={kind}>
                                        <article
                                            className="cloud-kind-card"
                                            id={thumbnailId}
                                            data-cloud-kind={kind}
                                            tabIndex={0}
                                        >
                                            <div
                                                className="cloud-kind-image-frame"
                                            >
                                                <img
                                                    className="cloud-kind-image"
                                                    src={CLOUD_KIND_IMAGES[kind]}
                                                    alt={cloudKind.label + ' clouds'}
                                                    loading="lazy"
                                                    draggable={false}
                                                />
                                                <WaBadge
                                                    className="cloud-kind-count"
                                                    variant="brand"
                                                    appearance="filled"
                                                    aria-label={kindLayerCount + (kindLayerCount === 1
                                                        ? ' active layer'
                                                        : ' active layers')}
                                                >
                                                    {kindLayerCount}
                                                </WaBadge>
                                                <div className="cloud-kind-overlay">
                                                    <div className="cloud-kind-actions">
                                                        <CloudActionButton
                                                            id={getActionId(kind, 'add')}
                                                            label={addLabel}
                                                            icon={UI_ACTIONS.addCloudLayer.icon}
                                                            variant="brand"
                                                            appearance="filled"
                                                            showTooltip={false}
                                                            cloudKind={kind}
                                                            cloudAction="add"
                                                        />
                                                        {kindLayers.length > 0 && (
                                                            <CloudActionButton
                                                                id={getActionId(kind, 'remove')}
                                                                label={removeLabel}
                                                                icon={UI_ACTIONS.removeCloudLayer.icon}
                                                                variant="danger"
                                                                appearance="filled"
                                                                showTooltip={false}
                                                                cloudKind={kind}
                                                                cloudAction="remove"
                                                            />
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                            <WaTooltip for={thumbnailId} placement="top">{cloudKind.label}</WaTooltip>
                                        </article>
                                    </WaCarouselItem>
                                )
                            })}
                        </WaCarousel>
                    </section>

                    <section className="cloud-layer-list-panel" aria-labelledby="cloud-layer-active-title">
                        <h4 className="cloud-layer-panel-title wa-split wa-align-items-center" id="cloud-layer-active-title">
                            Active layers
                        </h4>
                        {layerLimitMessage && (
                            <WaCallout
                                className="weather-settings-warning-callout"
                                open
                                size="s"
                                variant="warning"
                                appearance="outlined"
                                aria-live="polite"
                            >
                                <WaIcon slot="icon" {...UI_ICONS.warning} aria-hidden="true"/>
                                {layerLimitMessage}
                            </WaCallout>
                        )}
                        {layers.length > 0 ? (
                            <div
                                className="cloud-layer-selector"
                                role="group"
                                aria-labelledby="cloud-layer-active-title"
                            >
                                <WaSelect
                                    aria-label={UI_LABELS.cloudLayer}
                                    className="cloud-layer-select"
                                    size="s"
                                    value={selectedLayer?.id ?? ''}
                                    onChange={event => {
                                        const nextLayerId = getCloudControlValue(event)
                                        if (layers.some(layer => layer.id === nextLayerId)) {
                                            setSelectedLayerId(nextLayerId)
                                        }
                                    }}
                                >
                                    {layers.map(layer => {
                                        const cloudKind = CLOUD_KINDS[layer.kind]
                                        const optionLabel = cloudKind.label

                                        return (
                                            <WaOption
                                                key={layer.id}
                                                value={layer.id}
                                                label={optionLabel}
                                            >
                                                {optionLabel}
                                                <small slot="end" className="cloud-layer-option-summary">
                                                    {layer.enabled ? 'Shown' : 'Hidden'}
                                                    {' · '}
                                                    {formatCloudValue(layer.base, 'm')}
                                                </small>
                                            </WaOption>
                                        )
                                    })}
                                    {selectedLayer && selectedLayerVisibilityAction && (
                                        <div
                                            slot="end"
                                            className="cloud-layer-option-actions"
                                            onClick={event => event.stopPropagation()}
                                            onPointerDown={event => event.stopPropagation()}
                                            onKeyDown={event => event.stopPropagation()}
                                        >
                                            <CloudActionButton
                                                id={getActionId(selectedLayer.id, 'visibility')}
                                                label={selectedLayerVisibilityLabel}
                                                icon={selectedLayerVisibilityAction.icon}
                                                onClick={() => toggleLayerVisibility(selectedLayer.id)}
                                            />
                                            <CloudActionButton
                                                id={getActionId(selectedLayer.id, 'remove')}
                                                label={selectedLayerRemoveLabel}
                                                icon={UI_ACTIONS.removeCloudLayer.icon}
                                                variant="danger"
                                                onClick={() => removeLayer(selectedLayer.id)}
                                            />
                                            <CloudActionButton
                                                id={getActionId(selectedLayer.id, 'clone')}
                                                label={selectedLayerCloneLabel}
                                                icon={UI_ACTIONS.cloneCloudLayer.icon}
                                                onClick={cloneSelectedLayer}
                                            />
                                        </div>
                                    )}
                                </WaSelect>
                            </div>
                        ) : (
                            <WaCallout
                                className="weather-settings-empty-state cloud-layer-empty-state"
                                open
                                variant="neutral"
                            >
                                <WaIcon slot="icon" {...UI_ACTIONS.enableClouds.icon} aria-hidden="true"/>
                                <strong>No cloud layer selected</strong>
                                <p>Add a cloud type above to create a layer.</p>
                            </WaCallout>
                        )}
                    </section>

                    {selectedLayer && (selectedLayer.enabled ? (
                        <section className="cloud-layer-editor" aria-labelledby="cloud-layer-settings-title">
                            <h4 className="cloud-layer-settings-title" id="cloud-layer-settings-title">
                                Layer settings · {CLOUD_KINDS[selectedLayer.kind].label}
                            </h4>
                            <WaSelect
                                label="Wind direction"
                                label-at-start
                                value={String(selectedWindDirection)}
                                onChange={event => {
                                    const direction = Number(getCloudControlValue(event))
                                    if (CLOUD_WIND_DIRECTIONS.some(option => option.degrees === direction)) {
                                        updateLayer({windDirection: direction})
                                    }
                                }}
                            >
                                <WaIcon
                                    {...UI_ICONS.windDirection}
                                    className="cloud-wind-direction-icon"
                                    slot="start"
                                    style={{transform: `rotate(${selectedWindArrowRotation}deg)`}}
                                    aria-hidden="true"
                                />
                                {CLOUD_WIND_DIRECTIONS.map(({label, degrees}) => (
                                    <WaOption key={degrees} value={String(degrees)}>
                                        <WaIcon
                                            {...UI_ICONS.windDirection}
                                            className="cloud-wind-direction-icon"
                                            slot="start"
                                            style={{transform: `rotate(${(degrees + 180) % 360}deg)`}}
                                            aria-hidden="true"
                                        />
                                        {label}
                                    </WaOption>
                                ))}
                            </WaSelect>
                            {CLOUD_LAYER_FIELDS.map(field => {
                                const units = resolveCloudControlUnits(field, unitSystem)

                                return (
                                    <CloudSlider
                                        key={field.key}
                                        label={field.label}
                                        value={selectedLayer[field.key] * units.valueScale}
                                        minimum={units.minimum}
                                        maximum={units.maximum}
                                        step={units.step}
                                        unit={units.unit}
                                        onInput={setLayerValue(field.key, units.valueScale, previewLayer)}
                                        onChange={setLayerValue(field.key, units.valueScale)}
                                        onCancelInput={onCancelInput}
                                    />
                                )
                            })}
                        </section>
                    ) : (
                        <WaCallout
                            className="weather-settings-warning-callout cloud-layer-empty-state"
                            open
                            size="s"
                            variant="warning"
                            appearance="outlined"
                        >
                            <WaIcon slot="icon" {...UI_ICONS.warning}/>
                            {CLOUD_KINDS[selectedLayer.kind].label} layer is disabled
                        </WaCallout>
                    ))}
                </div>
            </WaCard>
        </div>
    )
}

/** Render the global Sun/daylight or night-lighting settings for one Weather tab. */
export const CloudSunControls = ({
    panel = 'daylight', cloud, waterMask, onFrameSun, onOrientNorth, onInput, onUpdate, onCancelInput,
    testMode = null, onTestModeChange = null, replayAuto = false, moonPosition = null, previewSolarMode = null,
    onPreviewSolarModeChange = null, replayDynamicSun = false, disabled = false,
}) => {
    const [sunNotice, setSunNotice] = useState('')
    const [northNotice, setNorthNotice] = useState('')
    const [activeSolarTab, setActiveSolarTab] = useState(() => cloud.sunEffectMode)
    const activeSunEffectMode = activeSolarTab === 'sunrise' || activeSolarTab === 'sunset'
        ? activeSolarTab
        : cloud.sunEffectMode
    const cardinalAzimuth = CLOUD_SUN_EFFECT_MODES[activeSunEffectMode].azimuth
    const cardinalAction = activeSunEffectMode === 'sunrise'
        ? UI_ACTIONS.frameSunriseEast
        : UI_ACTIONS.frameSunsetWest
    const selectedMoonPhase = CLOUD_MOON_PHASES.find(phase => phase.key === cloud.moonPhase) ?? CLOUD_MOON_PHASES[0]
    const moonPositionMode = replayAuto ? 'auto' : cloud.moonPositionMode ?? 'auto'
    const displayedMoonPosition = moonPositionMode === 'manual'
        ? {azimuth: cloud.moonAzimuth ?? 0, elevation: cloud.moonElevation ?? 0}
        : {azimuth: moonPosition?.azimuth ?? cloud.moonAzimuth ?? 0,
            elevation: moonPosition?.elevation ?? cloud.moonElevation ?? 0}

    useEffect(() => {
        if (previewSolarMode === 'sunrise' || previewSolarMode === 'sunset') {
            setActiveSolarTab(previewSolarMode)
        }
    }, [previewSolarMode])

    /** Test one lighting panel with temporary mode activation and a visible running state. */
    const renderLightingTestButton = mode => {
        const testActive = testMode === mode
        const startAction = mode === 'daylight' ? UI_ACTIONS.testDaylightSettings : UI_ACTIONS.testNightSettings
        const stopAction = mode === 'daylight'
            ? UI_ACTIONS.stopDaylightSettingsTest
            : UI_ACTIONS.stopNightSettingsTest
        const action = testActive ? stopAction : startAction

        return <WaButton
            className={mode === 'night'
                ? 'weather-night-test-button half-width'
                : 'weather-light-test-button'}
            size="s"
            appearance={testActive ? 'filled' : 'outlined'}
            aria-label={action.ariaLabel}
            aria-pressed={testActive}
            disabled={disabled}
            onClick={() => onTestModeChange?.(testActive ? null : mode)}
        >
            <WaIcon slot="start" {...action.icon} aria-hidden="true"/>
            {action.label}
        </WaButton>
    }

    /** Keep camera framing available while Day mode is disabled or another solar tab is selected. */
    const renderFrameSunButton = () => onFrameSun && <>
        <WaButton
            size="s"
            appearance="outlined"
            disabled={disabled}
            onClick={() => setSunNotice(onFrameSun(cloud))}
        >
            <WaIcon slot="start" {...UI_ACTIONS.frameSun.icon}/>
            {UI_ACTIONS.frameSun.label}
        </WaButton>
        {sunNotice && <span role="status">{sunNotice}</span>}
    </>

    /** Restore the cardinal bearing without resetting the chosen elevation or palette. */
    const centerCardinalSun = () => {
        const patch = {sunAzimuth: cardinalAzimuth}
        onUpdate(patch)
        setSunNotice(onFrameSun({...cloud, ...patch}))
    }

    /** Enable auroras only while night view is active. */
    const setAuroraEnabled = event => onUpdate({auroraEnabled: event?.target?.checked === true})

    /** Preview one numeric light setting while its slider is moving. */
    const previewSetting = (key, scale = 1) => event => {
        const patch = getCloudNumberPatch(event, key, scale)
        if (!patch) {
            onCancelInput?.()
            return
        }

        onInput?.(patch)
    }

    /** Commit one numeric light setting after slider interaction. */
    const setNumericSetting = (key, scale = 1) => event => {
        const patch = getCloudNumberPatch(event, key, scale)
        if (!patch) {
            onCancelInput?.()
            return
        }

        setSunNotice('')
        onUpdate(patch)
    }

    /** Commit one supported low-sun color tone. */
    const setSunsetTone = event => {
        const tone = getCloudControlValue(event)
        if (Object.hasOwn(CLOUD_SUNSET_TONES, tone)) {
            onUpdate({sunsetTone: tone})
        }
    }

    /** Select one sunrise or sunset profile and restore its saved solar position. */
    const selectSunEffectMode = mode => {
        if (!Object.hasOwn(CLOUD_SUN_EFFECT_MODES, mode)) {
            return
        }

        setActiveSolarTab(mode)
        onPreviewSolarModeChange?.(mode)
        if (cloud.sunEffectMode !== mode) {
            setSunNotice('')
            onUpdate({sunEffectMode: mode, ...solarPositionForMode(cloud, mode)})
        }
    }

    /** Keep the environment panel on its current profile and switch between dawn and dusk profiles. */
    const handleSolarTabShow = event => {
        const name = event.detail?.name
        if (name === 'environment') {
            setActiveSolarTab(name)
            return
        }

        selectSunEffectMode(name)
    }

    /** Commit one supported aurora color palette. */
    const setAuroraColor = event => {
        const color = getCloudControlValue(event)
        if (Object.hasOwn(CLOUD_AURORA_COLOR_MODES, color)) {
            onUpdate({auroraColor: color})
        }
    }

    /** Commit one supported global Moon phase setting. */
    const setMoonPhase = event => {
        const phase = getCloudControlValue(event)
        if (CLOUD_MOON_PHASES.some(candidate => candidate.key === phase)) {
            onUpdate({moonPhase: phase})
        }
    }

    /** Choose clock-following Moon coordinates or seed a manual position from the current sky. */
    const setMoonPositionMode = event => {
        const mode = getCloudControlValue(event)
        if (mode === 'auto') {
            onUpdate({moonPositionMode: 'auto'})
            return
        }
        if (mode !== 'manual') {
            return
        }

        const azimuth = Number(moonPosition?.azimuth)
        const elevation = Number(moonPosition?.elevation)
        onUpdate({
            moonPositionMode: 'manual',
            moonAzimuth: Math.round(Number.isFinite(azimuth) ? azimuth : cloud.moonAzimuth),
            moonElevation: Math.round(Number.isFinite(elevation) ? elevation : cloud.moonElevation),
        })
    }

    /** Stop an active orbit and restore the map camera's North heading. */
    const orientMapNorth = async () => {
        setNorthNotice('')
        try {
            setNorthNotice((await onOrientNorth?.()) ?? '')
        } catch {
            setNorthNotice('Could not orient the map to North.')
        }
    }

    /** Render low-sun controls for one saved Sunrise or Sunset profile. */
    const renderSolarProfile = mode => {
        const modeLabel = CLOUD_SUN_EFFECT_MODES[mode].label
        const fields = SOLAR_FIELDS.filter(({propagation, sunsetOnly}) => (
            !propagation && (!sunsetOnly || mode === 'sunset')
        ))

        return <section className="cloud-light-section" aria-label={`${modeLabel} lighting`}>
            <h4 className="cloud-light-section-heading">{modeLabel} lighting</h4>
            {activeSolarTab === mode && <>
                {!replayDynamicSun && cloud.sunAzimuth !== CLOUD_SUN_EFFECT_MODES[mode].azimuth && <WaButton
                    size="s"
                    appearance="outlined"
                    disabled={disabled}
                    onClick={centerCardinalSun}
                >
                    <WaIcon slot="start" {...cardinalAction.icon}/>
                    {cardinalAction.label}
                </WaButton>}
            </>}
            {fields.map(({suffix, label}) => {
                const key = mode + suffix
                return <CloudSlider
                    key={key}
                    label={modeLabel + ' ' + label}
                    value={Math.round(cloud[key] * 100)}
                    minimum={0}
                    maximum={100}
                    step={5}
                    unit="%"
                    disabled={disabled}
                    onInput={previewSetting(key, 100)}
                    onChange={setNumericSetting(key, 100)}
                    onCancelInput={onCancelInput}
                />
            })}
            {mode === 'sunset' && <WaSelect
                label="Sunset tone"
                label-at-start
                value={cloud.sunsetTone}
                disabled={disabled}
                onChange={setSunsetTone}
            >
                {Object.entries(CLOUD_SUNSET_TONES).map(([tone, {label}]) => (
                    <WaOption key={tone} value={tone}>{label}</WaOption>
                ))}
            </WaSelect>}
        </section>
    }

    return (
        <div className="weather-settings-content cloud-settings-content">
            <WaCard className="weather-settings-card" appearance="plain">
                <div className="weather-settings-controls">
                    {panel === 'daylight' && renderFrameSunButton()}
                    {panel === 'daylight' && (cloud.daylightEnabled || testMode === 'daylight' ? <>
                        <div className="cloud-light-section">
                            <CloudSlider
                                label="Sun azimuth"
                                value={cloud.sunAzimuth}
                                minimum={0}
                                maximum={360}
                                step={1}
                                unit="°"
                                disabled={disabled || replayDynamicSun}
                                onInput={previewSetting('sunAzimuth')}
                                onChange={setNumericSetting('sunAzimuth')}
                                onCancelInput={onCancelInput}
                            />
                            <CloudSlider
                                label="Sun elevation"
                                value={cloud.sunElevation}
                                minimum={replayDynamicSun ? CELESTIAL_ELEVATION.min : SUN_ELEVATION.min}
                                maximum={CELESTIAL_ELEVATION.max}
                                step={1}
                                unit="°"
                                disabled={disabled || replayDynamicSun}
                                onInput={previewSetting('sunElevation')}
                                onChange={setNumericSetting('sunElevation')}
                                onCancelInput={onCancelInput}
                            />
                            {renderLightingTestButton('daylight')}
                        </div>
                        <WaTabGroup
                            className="cloud-solar-tabs"
                            active={activeSolarTab}
                            onWaTabShow={handleSolarTabShow}
                        >
                            <WaTab slot="nav" panel="sunrise">Sunrise</WaTab>
                            <WaTab slot="nav" panel="sunset">Sunset</WaTab>
                            <WaTab slot="nav" panel="environment">Environment</WaTab>
                            <WaTabPanel name="sunrise" className="cloud-solar-tab-panel">
                                {renderSolarProfile('sunrise')}
                            </WaTabPanel>
                            <WaTabPanel name="sunset" className="cloud-solar-tab-panel">
                                {renderSolarProfile('sunset')}
                            </WaTabPanel>
                            <WaTabPanel name="environment" className="cloud-solar-tab-panel">
                                <section
                                    className="cloud-light-section"
                                    aria-label={`${CLOUD_SUN_EFFECT_MODES[cloud.sunEffectMode].label} environment settings`}
                                >
                                    <h4 className="cloud-light-section-heading">
                                        {CLOUD_SUN_EFFECT_MODES[cloud.sunEffectMode].label} environment
                                    </h4>
                                    {SOLAR_FIELDS.filter(({propagation}) => propagation).map(({suffix, label, water}) => {
                                        const key = cloud.sunEffectMode + suffix
                                        return <CloudSlider
                                            key={key}
                                            label={label}
                                            value={Math.round(cloud[key] * 100)}
                                            minimum={0}
                                            maximum={100}
                                            step={5}
                                            unit="%"
                                            disabled={disabled || (water && waterMask === false)}
                                            onInput={previewSetting(key, 100)}
                                            onChange={setNumericSetting(key, 100)}
                                            onCancelInput={onCancelInput}
                                        />
                                    })}
                                    <CloudSlider
                                        label="Cloud iridescence"
                                        value={Math.round(cloud.iridescence * 100)}
                                        minimum={0}
                                        maximum={100}
                                        step={5}
                                        unit="%"
                                        disabled={disabled}
                                        onInput={previewSetting('iridescence', 100)}
                                        onChange={setNumericSetting('iridescence', 100)}
                                        onCancelInput={onCancelInput}
                                    />
                                    {waterMask === false && <span role="status">
                                        Water reflections and waves require a terrain water mask. Mapterhorn and Re:Earth World Terrain provide one.
                                    </span>}
                                </section>
                            </WaTabPanel>
                        </WaTabGroup>
                    </> : <>
                        <p className="weather-settings-empty-state">
                            Day mode is disabled. Turn it on above to adjust daylight settings.
                        </p>
                        {renderLightingTestButton('daylight')}
                    </>)}
                    {panel === 'night' && <>
                        <section className="cloud-light-section" aria-label="Moon settings">
                            <WaSelect
                                label="Moon phase"
                                label-at-start
                                value={replayAuto ? 'auto' : cloud.moonPhase}
                                disabled={disabled || replayAuto}
                                onChange={setMoonPhase}
                            >
                                <WaIcon
                                    slot="start"
                                    {...getMoonPhaseIconProps(replayAuto ? CLOUD_MOON_PHASES[0] : selectedMoonPhase)}
                                    aria-hidden="true"
                                />
                                {CLOUD_MOON_PHASES.map(phase => <WaOption
                                    key={phase.key}
                                    value={phase.key}
                                    label={phase.label}
                                >
                                    <WaIcon
                                        slot="start"
                                        {...getMoonPhaseIconProps(phase)}
                                        aria-hidden="true"
                                    />
                                    {phase.label}
                                </WaOption>)}
                            </WaSelect>
                            <WaSelect
                                label="Moon position"
                                label-at-start
                                value={moonPositionMode}
                                disabled={disabled || replayAuto}
                                onChange={setMoonPositionMode}
                            >
                                <WaIcon
                                    slot="start"
                                    {...(moonPositionMode === 'auto'
                                        ? getMoonPhaseIconProps(CLOUD_MOON_PHASES[0])
                                        : UI_ICONS.compass)}
                                    aria-hidden="true"
                                />
                                <WaOption value="auto" label="Follow scene time">
                                    <WaIcon slot="start" {...getMoonPhaseIconProps(CLOUD_MOON_PHASES[0])} aria-hidden="true"/>
                                    Follow scene time
                                </WaOption>
                                <WaOption value="manual" label="Manual">
                                    <WaIcon slot="start" {...UI_ICONS.compass} aria-hidden="true"/>
                                    Manual
                                </WaOption>
                            </WaSelect>
                            <CloudSlider
                                label="Moon azimuth"
                                value={Math.round(displayedMoonPosition.azimuth)}
                                minimum={0}
                                maximum={360}
                                step={1}
                                unit="°"
                                disabled={disabled || replayAuto || moonPositionMode !== 'manual'}
                                onInput={previewSetting('moonAzimuth')}
                                onChange={setNumericSetting('moonAzimuth')}
                                onCancelInput={onCancelInput}
                            />
                            <CloudSlider
                                label="Moon elevation"
                                value={Math.round(displayedMoonPosition.elevation)}
                                minimum={CELESTIAL_ELEVATION.min}
                                maximum={CELESTIAL_ELEVATION.max}
                                step={1}
                                unit="°"
                                disabled={disabled || replayAuto || moonPositionMode !== 'manual'}
                                onInput={previewSetting('moonElevation')}
                                onChange={setNumericSetting('moonElevation')}
                                onCancelInput={onCancelInput}
                            />
                            {replayAuto && <p className="weather-settings-mode-note" role="status">
                                Auto Replay follows route time for the Moon phase and position. The saved Weather settings apply outside Auto Replay and in Fixed Replay.
                            </p>}
                        </section>
                        {cloud.nightViewEnabled || testMode === 'night' ? <section className="cloud-light-section" aria-label="Night lighting">
                            <h4 className="cloud-light-section-heading">Night lighting</h4>
                            <CloudSlider
                                label="Moon intensity"
                                value={Math.round(cloud.moonIntensity * 100)}
                                minimum={0}
                                maximum={100}
                                step={5}
                                unit="%"
                                disabled={disabled}
                                onInput={previewSetting('moonIntensity', 100)}
                                onChange={setNumericSetting('moonIntensity', 100)}
                                onCancelInput={onCancelInput}
                            />
                            <CloudSlider
                                label="Scene brightness"
                                value={Math.round(cloud.sceneBrightness * 100)}
                                minimum={0}
                                maximum={200}
                                step={1}
                                unit="%"
                                disabled={disabled}
                                onInput={previewSetting('sceneBrightness', 100)}
                                onChange={setNumericSetting('sceneBrightness', 100)}
                                onCancelInput={onCancelInput}
                            />
                            {renderLightingTestButton('night')}
                            <WaDivider className="weather-settings-divider"/>
                            <section className="cloud-light-section" aria-label="Auroras">
                                <CloudLightModeSwitch
                                    label="Auroras"
                                    checked={cloud.auroraEnabled}
                                    disabled={disabled}
                                    onChange={setAuroraEnabled}
                                    fullWidth
                                />
                                {cloud.auroraEnabled && <>
                                    <CloudSlider
                                        label="Aurora intensity"
                                        value={Math.round(cloud.auroraIntensity * 100)}
                                        minimum={0}
                                        maximum={100}
                                        step={5}
                                        unit="%"
                                        disabled={disabled}
                                        onInput={previewSetting('auroraIntensity', 100)}
                                        onChange={setNumericSetting('auroraIntensity', 100)}
                                        onCancelInput={onCancelInput}
                                    />
                                    <CloudSlider
                                        label="Aurora curtains"
                                        value={cloud.auroraLayerCount}
                                        minimum={1}
                                        maximum={5}
                                        step={1}
                                        unit=""
                                        disabled={disabled}
                                        onInput={previewSetting('auroraLayerCount')}
                                        onChange={setNumericSetting('auroraLayerCount')}
                                        onCancelInput={onCancelInput}
                                    />
                                    <WaSelect
                                        label="Aurora color"
                                        label-at-start
                                        value={cloud.auroraColor}
                                        disabled={disabled}
                                        onChange={setAuroraColor}
                                    >
                                        <span
                                            slot="start"
                                            className="cloud-aurora-color-swatch"
                                            data-color={cloud.auroraColor}
                                            aria-hidden="true"
                                        />
                                        {Object.entries(CLOUD_AURORA_COLOR_MODES).map(([color, {label}]) => (
                                            <WaOption key={color} value={color} label={label}>
                                                <span
                                                    slot="start"
                                                    className="cloud-aurora-color-swatch"
                                                    data-color={color}
                                                    aria-hidden="true"
                                                />
                                                {label}
                                            </WaOption>
                                        ))}
                                    </WaSelect>
                                    {onOrientNorth && <>
                                        <WaButton
                                            className="cloud-aurora-north-button"
                                            size="s"
                                            appearance="outlined"
                                            disabled={disabled}
                                            aria-label={UI_ACTIONS.northOrientation.label}
                                            onClick={orientMapNorth}
                                        >
                                            <WaIcon slot="start" {...UI_ACTIONS.northOrientation.icon}/>
                                            {UI_ACTIONS.northOrientation.label}
                                        </WaButton>
                                        {northNotice && <span role="status">{northNotice}</span>}
                                    </>}
                                </>}
                            </section>
                        </section> : <>
                            <p className="weather-settings-empty-state">
                                Night mode is disabled. The Moon phase setting remains available for Weather and Fixed Replay.
                            </p>
                            {renderLightingTestButton('night')}
                        </>}
                    </>}
                </div>
            </WaCard>
        </div>
    )
}
