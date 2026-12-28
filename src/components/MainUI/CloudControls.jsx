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
 * Last modified: 2026-12-28
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {
    CLOUD_KINDS, CLOUD_QUALITY, CLOUD_SCENES, MAX_CLOUD_LAYERS,
    CLOUD_WIND_DIRECTIONS, makeCloudLayer, makeCloudScene, nextCloudLayerSeed,
    normalizeCloudWindDirection, sortCloudLayersByBase,
} from '@Core/ui/clouds/CloudState'
import { resolveCloudControlUnits } from '@Core/ui/clouds/CloudControlUnits'
import { UI_ACTIONS, UI_ICONS } from '@Core/ui/metadata/uiActionCatalog'
import { INTERNATIONAL } from '@Utils/UnitUtils'
import {
    WaBadge, WaButton, WaCallout, WaCard, WaCarousel, WaCarouselItem, WaDivider, WaIcon, WaOption, WaSelect, WaSlider,
    WaSwitch, WaTooltip,
} from '@awesome.me/webawesome/dist/react'
import { useId, useState } from 'react'

const CLOUD_KIND_DRAG_TYPE = 'application/x-lgs1920-cloud-kind'
const CLOUD_LAYER_DRAG_TYPE = 'application/x-lgs1920-cloud-layer'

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
    if (unit === '%') {
        return `${formatted}%`
    }

    return unit === '°' ? `${formatted}${unit}` : `${formatted} ${unit}`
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

/** Render an accessible Web Awesome icon button with its matching tooltip. */
const CloudActionButton = ({
    id, label, icon, onClick, disabled = false, variant = 'neutral', appearance = 'plain', tooltipLabel = label,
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
            onClick={onClick}
        >
            <WaIcon {...icon} aria-hidden="true"/>
        </WaButton>
        <WaTooltip for={id} placement="top">{tooltipLabel}</WaTooltip>
    </>
)

/** Render cloud simulator settings in the weather drawer. */
export const CloudControls = ({cloud, onInput, onUpdate, onCancelInput, unitSystem = INTERNATIONAL}) => {
    const [selectedLayerId, setSelectedLayerId] = useState(sortCloudLayersByBase(cloud.layers)[0]?.id ?? '')
    const [dropTarget, setDropTarget] = useState(null)
    const tooltipIdPrefix = 'cloud-controls-' + useId().replace(/[^a-zA-Z0-9_-]/g, '')
    const layers = sortCloudLayersByBase(cloud.layers)
    const selectedLayer = layers.find(layer => layer.id === selectedLayerId) ?? layers[0]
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
        if (!Object.hasOwn(CLOUD_KINDS, kind) || cloud.layers.length >= MAX_CLOUD_LAYERS) {
            return
        }

        const seed = nextCloudLayerSeed(layers)
        const layer = makeCloudLayer(kind, seed)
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

    /** Toggle the visibility of one cloud layer without changing the selection. */
    const toggleLayerVisibility = layerId => {
        const layer = layers.find(candidate => candidate.id === layerId)
        if (!layer) {
            return
        }

        onUpdate({
            scene: 'custom',
            layers: sortCloudLayersByBase(layers.map(candidate => candidate.id === layerId
                ? {...candidate, enabled: !candidate.enabled}
                : candidate)),
        })
    }

    /** Start dragging a cloud kind toward the active-layer selector. */
    const startKindDrag = (event, kind) => {
        event.dataTransfer.effectAllowed = 'copy'
        event.dataTransfer.setData(CLOUD_KIND_DRAG_TYPE, kind)
    }

    /** Start dragging one active layer toward the cloud-kind gallery for removal. */
    const startLayerDrag = (event, layerId) => {
        event.dataTransfer.effectAllowed = 'move'
        event.dataTransfer.setData(CLOUD_LAYER_DRAG_TYPE, layerId)
        setSelectedLayerId(layerId)
    }

    /** Allow a cloud-kind card to be dropped into the active-layer selector. */
    const allowLayerDrop = event => {
        if (cloud.layers.length >= MAX_CLOUD_LAYERS) {
            return
        }

        if (!Array.from(event.dataTransfer.types ?? []).includes(CLOUD_KIND_DRAG_TYPE)) {
            return
        }

        event.preventDefault()
        event.dataTransfer.dropEffect = 'copy'
        setDropTarget('layers')
    }

    /** Allow an active layer to be dropped onto the cloud-kind gallery for removal. */
    const allowGalleryDrop = event => {
        if (!Array.from(event.dataTransfer.types ?? []).includes(CLOUD_LAYER_DRAG_TYPE)) {
            return
        }

        event.preventDefault()
        event.dataTransfer.dropEffect = 'move'
        setDropTarget('gallery')
    }

    /** Add the cloud kind dropped into the active-layer selector. */
    const handleLayerDrop = event => {
        event.preventDefault()
        setDropTarget(null)
        addLayer(event.dataTransfer.getData(CLOUD_KIND_DRAG_TYPE))
    }

    /** Remove the active layer dropped onto the cloud-kind gallery. */
    const handleGalleryDrop = event => {
        event.preventDefault()
        setDropTarget(null)
        removeLayer(event.dataTransfer.getData(CLOUD_LAYER_DRAG_TYPE))
    }

    /** Appliquer un préréglage tout en conservant le rendu et l'animation. */
    const setScene = event => {
        const sceneName = getCloudControlValue(event)
        if (!Object.hasOwn(CLOUD_SCENES, sceneName)) {
            return
        }

        const scene = makeCloudScene(sceneName)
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
                    <CloudSlider
                        label="Sun azimuth"
                        value={cloud.sunAzimuth}
                        minimum={0}
                        maximum={360}
                        step={1}
                        unit="°"
                        onInput={previewSetting('sunAzimuth')}
                        onChange={setNumericSetting('sunAzimuth')}
                        onCancelInput={onCancelInput}
                    />
                    <CloudSlider
                        label="Sun elevation"
                        value={cloud.sunElevation}
                        minimum={5}
                        maximum={85}
                        step={1}
                        unit="°"
                        onInput={previewSetting('sunElevation')}
                        onChange={setNumericSetting('sunElevation')}
                        onCancelInput={onCancelInput}
                    />
                </div>
            </WaCard>

            <WaDivider className="weather-settings-divider"/>

            <WaCard className="weather-settings-card" appearance="plain">
                <div className="weather-settings-controls">
                    <section className="cloud-layer-list-panel" aria-labelledby="cloud-layer-choices-title">
                        <h4 className="cloud-layer-panel-title" id="cloud-layer-choices-title">Cloud types</h4>
                        <WaCarousel
                            className="cloud-kind-gallery"
                            orientation="horizontal"
                            navigation
                            loop
                            slides-per-page="3"
                            slides-per-move="1"
                            aria-labelledby="cloud-layer-choices-title"
                            data-drop-active={dropTarget === 'gallery'}
                            onDragOver={allowGalleryDrop}
                            onDrop={handleGalleryDrop}
                            onDragLeave={() => setDropTarget(null)}
                        >
                            {Object.entries(CLOUD_KINDS).map(([kind, cloudKind]) => {
                                const kindLayerCount = layers.filter(layer => layer.kind === kind).length
                                const canAddLayer = layers.length < MAX_CLOUD_LAYERS
                                const addLabel = UI_ACTIONS.addCloudLayer.label + ': ' + cloudKind.label
                                const removeLabel = UI_ACTIONS.removeCloudLayer.label + ': ' + cloudKind.label

                                return (
                                    <WaCarouselItem className="cloud-kind-slide" key={kind}>
                                        <article
                                            className="cloud-kind-card"
                                            draggable={canAddLayer}
                                            onDragStart={event => startKindDrag(event, kind)}
                                            onDragEnd={() => setDropTarget(null)}
                                        >
                                            <div className="cloud-kind-image-frame">
                                                <img
                                                    className="cloud-kind-image"
                                                    src={CLOUD_KIND_IMAGES[kind]}
                                                    alt={cloudKind.label + ' clouds'}
                                                    loading="lazy"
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
                                                            tooltipLabel={cloudKind.label}
                                                            disabled={!canAddLayer}
                                                            onClick={() => addLayer(kind)}
                                                        />
                                                        {kindLayerCount > 0 && (
                                                            <CloudActionButton
                                                                id={getActionId(kind, 'remove')}
                                                                label={removeLabel}
                                                                icon={UI_ACTIONS.removeCloudLayer.icon}
                                                                variant="danger"
                                                                appearance="filled"
                                                                tooltipLabel={cloudKind.label}
                                                                onClick={() => removeCloudKind(kind)}
                                                            />
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        </article>
                                    </WaCarouselItem>
                                )
                            })}
                        </WaCarousel>
                    </section>

                    <section className="cloud-layer-list-panel" aria-labelledby="cloud-layer-active-title">
                        <h4 className="cloud-layer-panel-title wa-split wa-align-items-center" id="cloud-layer-active-title">
                            <span>Active layers</span>
                            <span>{layers.length} / {MAX_CLOUD_LAYERS}</span>
                        </h4>
                        {layers.length > 0 ? (
                            <fieldset
                                className="cloud-layer-selector"
                                data-drop-active={dropTarget === 'layers'}
                                onDragOver={allowLayerDrop}
                                onDrop={handleLayerDrop}
                                onDragLeave={() => setDropTarget(null)}
                            >
                                <legend className="screen-reader-only">Selected cloud layers</legend>
                                <ul className="cloud-layer-option-list wa-stack wa-gap-2xs"
                                    aria-label="Selected cloud layers">
                                    {layers.map((layer, index) => {
                                        const cloudKind = CLOUD_KINDS[layer.kind]
                                        const isSelected = selectedLayer?.id === layer.id
                                        const visibilityAction = layer.enabled ? UI_ACTIONS.hide : UI_ACTIONS.show
                                        const visibilityLabel = visibilityAction.label + ' ' + cloudKind.label
                                            + ' layer ' + (index + 1)
                                        const removeLabel = UI_ACTIONS.removeCloudLayer.label + ': '
                                            + cloudKind.label + ' layer ' + (index + 1)

                                        return (
                                            <li key={layer.id}>
                                                <WaCard
                                                    className="cloud-layer-option"
                                                    appearance={isSelected ? 'filled-outlined' : 'outlined'}
                                                    data-selected={isSelected}
                                                    draggable
                                                    onDragStart={event => startLayerDrag(event, layer.id)}
                                                    onDragEnd={() => setDropTarget(null)}
                                                >
                                                    <div className="cloud-layer-option-content wa-split wa-align-items-center wa-gap-xs">
                                                        <label className="cloud-layer-option-select">
                                                            <input
                                                                className="cloud-layer-option-radio"
                                                                type="radio"
                                                                name={tooltipIdPrefix + '-selected-cloud-layer'}
                                                                value={layer.id}
                                                                checked={isSelected}
                                                                aria-label={'Layer ' + (index + 1) + ' · '
                                                                    + cloudKind.label}
                                                                onChange={() => setSelectedLayerId(layer.id)}
                                                            />
                                                            <span className="cloud-layer-option-label">
                                                                Layer {index + 1} · {cloudKind.label}
                                                            </span>
                                                            <small>
                                                                {layer.enabled ? 'Shown' : 'Hidden'}
                                                                {' · '}
                                                                {formatCloudValue(layer.base, 'm')}
                                                            </small>
                                                        </label>
                                                        <div className="cloud-layer-option-actions wa-cluster wa-gap-2xs wa-align-items-center">
                                                            <CloudActionButton
                                                                id={getActionId(layer.id, 'visibility')}
                                                                label={visibilityLabel}
                                                                icon={visibilityAction.icon}
                                                                onClick={() => toggleLayerVisibility(layer.id)}
                                                            />
                                                            <CloudActionButton
                                                                id={getActionId(layer.id, 'remove')}
                                                                label={removeLabel}
                                                                icon={UI_ACTIONS.removeCloudLayer.icon}
                                                                variant="danger"
                                                                onClick={() => removeLayer(layer.id)}
                                                            />
                                                        </div>
                                                    </div>
                                                </WaCard>
                                            </li>
                                        )
                                    })}
                                </ul>
                            </fieldset>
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

                    {selectedLayer && (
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
                    )}
                </div>
            </WaCard>
        </div>
    )
}
