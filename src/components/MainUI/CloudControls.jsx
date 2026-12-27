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
 * Last modified: 2026-12-27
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
import { UI_ACTIONS } from '@Core/ui/metadata/uiActionCatalog'
import { INTERNATIONAL } from '@Utils/UnitUtils'
import {
    WaCard, WaDivider, WaSelect, WaSlider, WaSwitch, WaOption,
} from '@awesome.me/webawesome/dist/react'
import { useEffect, useState } from 'react'

const CLOUD_KIND_DRAG_TYPE = 'application/x-lgs1920-cloud-kind'
const CLOUD_LAYER_DRAG_TYPE = 'application/x-lgs1920-cloud-layer'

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

/** Render cloud simulator settings in the weather drawer. */
export const CloudControls = ({cloud, onInput, onUpdate, onCancelInput, unitSystem = INTERNATIONAL}) => {
    const [selectedLayerId, setSelectedLayerId] = useState(cloud.layers[0]?.id ?? '')
    const [selectedKind, setSelectedKind] = useState(Object.keys(CLOUD_KINDS)[0] ?? '')
    const [dropTarget, setDropTarget] = useState(null)
    const layers = sortCloudLayersByBase(cloud.layers)
    const selectedLayer = layers.find(layer => layer.id === selectedLayerId)
    const layerEditor = selectedLayer ?? makeCloudLayer(selectedKind, nextCloudLayerSeed(cloud.layers))

    useEffect(() => {
        setSelectedLayerId(currentId => cloud.layers.some(layer => layer.id === currentId)
            ? currentId
            : (sortCloudLayersByBase(cloud.layers)[0]?.id ?? ''))
    }, [cloud.layers])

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

    /** Ajouter le type sélectionné si la limite de quatre couches le permet. */
    const addLayer = kind => {
        if (!Object.hasOwn(CLOUD_KINDS, kind) || cloud.layers.length >= MAX_CLOUD_LAYERS) {
            return
        }

        const seed = nextCloudLayerSeed(layers)
        const layer = makeCloudLayer(kind, seed)
        onUpdate({scene: 'custom', layers: sortCloudLayersByBase([...layers, layer])})
        setSelectedLayerId(layer.id)
        setSelectedKind(kind)
    }

    /** Supprimer la couche déposée et conserver une sélection valide. */
    const removeLayer = layerId => {
        const layer = layers.find(candidate => candidate.id === layerId)
        if (!layer) {
            return
        }

        const remainingLayers = sortCloudLayersByBase(layers.filter(candidate => candidate.id !== layerId))
        onUpdate({scene: 'custom', layers: remainingLayers})
        setSelectedKind(layer.kind)
        setSelectedLayerId(currentId => currentId === layerId ? (remainingLayers.at(-1)?.id ?? '') : currentId)
    }

    /** Commencer à déplacer un type de nuage depuis la liste des choix. */
    const startKindDrag = (event, kind) => {
        event.dataTransfer.effectAllowed = 'copy'
        event.dataTransfer.setData(CLOUD_KIND_DRAG_TYPE, kind)
        setSelectedKind(kind)
    }

    /** Commencer à déplacer une couche active vers les choix pour la supprimer. */
    const startLayerDrag = (event, layerId) => {
        event.dataTransfer.effectAllowed = 'move'
        event.dataTransfer.setData(CLOUD_LAYER_DRAG_TYPE, layerId)
        setSelectedLayerId(layerId)
    }

    /** Autoriser le dépôt d'un type dans la liste des couches actives. */
    const allowLayerDrop = event => {
        if (cloud.layers.length >= MAX_CLOUD_LAYERS) {
            return
        }

        event.preventDefault()
        event.dataTransfer.dropEffect = 'copy'
        setDropTarget('layers')
    }

    /** Autoriser le dépôt d'une couche active dans la liste des choix. */
    const allowChoiceDrop = event => {
        event.preventDefault()
        event.dataTransfer.dropEffect = 'move'
        setDropTarget('choices')
    }

    /** Ajouter le type déposé dans la liste des couches actives. */
    const handleLayerDrop = event => {
        event.preventDefault()
        setDropTarget(null)
        addLayer(event.dataTransfer.getData(CLOUD_KIND_DRAG_TYPE))
    }

    /** Supprimer la couche déposée dans la liste des choix. */
    const handleChoiceDrop = event => {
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
        setSelectedLayerId(scene.layers[0]?.id ?? '')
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
                    <div className="cloud-layer-lists">
                        <section className="cloud-layer-list-panel" aria-labelledby="cloud-layer-choices-title">
                            <h4 id="cloud-layer-choices-title">Cloud types</h4>
                            <ul
                                className="cloud-layer-list"
                                data-drop-active={dropTarget === 'choices'}
                                aria-label="Available cloud types"
                                onDragOver={allowChoiceDrop}
                                onDrop={handleChoiceDrop}
                            >
                                {Object.entries(CLOUD_KINDS).map(([kind, cloudKind]) => (
                                    <li key={kind}>
                                        <button
                                            type="button"
                                            className="cloud-layer-list-item"
                                            draggable={cloud.layers.length < MAX_CLOUD_LAYERS}
                                            aria-pressed={selectedKind === kind}
                                            onClick={() => setSelectedKind(kind)}
                                            onKeyDown={event => {
                                                if (event.key === 'Enter' || event.key === ' ') {
                                                    event.preventDefault()
                                                    addLayer(kind)
                                                }
                                            }}
                                            onDragStart={event => startKindDrag(event, kind)}
                                            onDragEnd={() => setDropTarget(null)}
                                        >
                                            <span>{cloudKind.label}</span>
                                            <small>{cloudKind.description}</small>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        </section>
                        <section className="cloud-layer-list-panel" aria-labelledby="cloud-layer-active-title">
                            <h4 id="cloud-layer-active-title">
                                Active layers <span>{cloud.layers.length} / {MAX_CLOUD_LAYERS}</span>
                            </h4>
                            <ul
                                className="cloud-layer-list"
                                data-drop-active={dropTarget === 'layers'}
                                aria-label="Selected cloud layers"
                                onDragOver={allowLayerDrop}
                                onDrop={handleLayerDrop}
                            >
                                {layers.map((layer, index) => (
                                    <li key={layer.id}>
                                        <button
                                            type="button"
                                            className="cloud-layer-list-item"
                                            draggable
                                            aria-pressed={selectedLayerId === layer.id}
                                            onClick={() => setSelectedLayerId(layer.id)}
                                            onKeyDown={event => {
                                                if (event.key === 'Backspace' || event.key === 'Delete') {
                                                    event.preventDefault()
                                                    removeLayer(layer.id)
                                                }
                                            }}
                                            onDragStart={event => startLayerDrag(event, layer.id)}
                                            onDragEnd={() => setDropTarget(null)}
                                        >
                                            <span>Layer {index + 1} · {CLOUD_KINDS[layer.kind].label}</span>
                                            <small>{layer.enabled ? 'Enabled' : 'Disabled'}</small>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        </section>
                    </div>
                    <h4 className="cloud-layer-settings-title">Layer settings</h4>
                    <WaSwitch
                        size="xs"
                        label-at-start
                        disabled={!selectedLayer}
                        checked={selectedLayer?.enabled === true}
                        onChange={event => updateLayer({enabled: event?.target?.checked === true})}
                    >
                        {UI_ACTIONS.enableSelectedCloudLayer.label}
                    </WaSwitch>
                    <WaSelect
                        label="Cloud type"
                        label-at-start
                        disabled={!selectedLayer}
                        value={layerEditor.kind}
                        onChange={event => {
                            const kind = getCloudControlValue(event)
                            if (Object.hasOwn(CLOUD_KINDS, kind)) {
                                updateLayer({kind})
                            }
                        }}
                    >
                        {Object.entries(CLOUD_KINDS).map(([kind, cloudKind]) => (
                            <WaOption key={kind} value={kind}>{cloudKind.label}</WaOption>
                        ))}
                    </WaSelect>
                    <WaSelect
                        label="Wind direction"
                        label-at-start
                        disabled={!selectedLayer}
                        value={String(normalizeCloudWindDirection(layerEditor.windDirection))}
                        onChange={event => {
                            const direction = Number(getCloudControlValue(event))
                            if (CLOUD_WIND_DIRECTIONS.some(option => option.degrees === direction)) {
                                updateLayer({windDirection: direction})
                            }
                        }}
                    >
                        {CLOUD_WIND_DIRECTIONS.map(({label, degrees}) => (
                            <WaOption key={degrees} value={String(degrees)}>{label}</WaOption>
                        ))}
                    </WaSelect>
                    {CLOUD_LAYER_FIELDS.map(field => {
                        const units = resolveCloudControlUnits(field, unitSystem)

                        return (
                            <CloudSlider
                                key={field.key}
                                label={field.label}
                                value={layerEditor[field.key] * units.valueScale}
                                minimum={units.minimum}
                                maximum={units.maximum}
                                step={units.step}
                                unit={units.unit}
                                disabled={!selectedLayer}
                                onInput={setLayerValue(field.key, units.valueScale, previewLayer)}
                                onChange={setLayerValue(field.key, units.valueScale)}
                                onCancelInput={onCancelInput}
                            />
                        )
                    })}
                </div>
            </WaCard>
        </div>
    )
}
