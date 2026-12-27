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
    normalizeCloudWindDirection,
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
    {key: 'base', label: 'Altitude de base', minimum: 0, maximum: 18000, step: 50, unit: 'm', scale: 1},
    {key: 'thickness', label: 'Épaisseur de couche', minimum: 100, maximum: 16000, step: 50, unit: 'm', scale: 1},
    {key: 'coverage', label: 'Couverture nuageuse', minimum: 0, maximum: 100, step: 5, unit: '%', scale: 100},
    {key: 'density', label: 'Densité', minimum: 0, maximum: 150, step: 5, unit: '%', scale: 100},
    {key: 'scale', label: 'Taille des nuages', minimum: 30, maximum: 400, step: 5, unit: '%', scale: 100},
    {key: 'erosion', label: 'Érosion des bords', minimum: 0, maximum: 80, step: 5, unit: '%', scale: 100},
    {key: 'windSpeed', label: 'Vitesse du vent', minimum: 0, maximum: 60, step: 1, unit: 'm/s', scale: 1},
    {key: 'shear', label: 'Cisaillement du vent', minimum: 0, maximum: 100, step: 5, unit: '%', scale: 100},
])

/** Lire la valeur sélectionnée dans un événement de formulaire Web Awesome. */
const getCloudControlValue = event => event?.detail?.value ?? event?.target?.value

/** Formater une valeur avec le format numérique français et son unité. */
const formatCloudValue = (value, unit) => {
    const formatted = new Intl.NumberFormat('fr-FR', {maximumFractionDigits: 2}).format(Number(value) || 0)
    if (unit === '%') {
        return `${formatted}\u00a0%`
    }

    return unit === '°' ? `${formatted}${unit}` : `${formatted} ${unit}`
}

/** Afficher un curseur Web Awesome pour un réglage de la simulation nuageuse. */
const CloudSlider = ({label, value, minimum, maximum, step, unit, onChange, disabled = false}) => (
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
        onChange={onChange}
    >
        <span slot="label" className="wa-split wa-align-items-center">
            <span>{label}</span>
            <output>{formatCloudValue(value, unit)}</output>
        </span>
    </WaSlider>
)

/** Afficher les réglages du simulateur de nuages dans le drawer météo. */
export const CloudControls = ({cloud, onUpdate, unitSystem = INTERNATIONAL}) => {
    const [selectedLayerId, setSelectedLayerId] = useState(cloud.layers[0]?.id ?? '')
    const [selectedKind, setSelectedKind] = useState(Object.keys(CLOUD_KINDS)[0] ?? '')
    const [dropTarget, setDropTarget] = useState(null)
    const selectedLayer = cloud.layers.find(layer => layer.id === selectedLayerId)
    const layerEditor = selectedLayer ?? makeCloudLayer(selectedKind, nextCloudLayerSeed(cloud.layers))

    useEffect(() => {
        setSelectedLayerId(currentId => cloud.layers.some(layer => layer.id === currentId)
            ? currentId
            : (cloud.layers[0]?.id ?? ''))
    }, [cloud.layers])

    /** Modifier la couche sélectionnée sans changer ses autres réglages. */
    const updateLayer = patch => {
        if (!selectedLayer) {
            return
        }

        onUpdate({
            scene: 'custom',
            layers: cloud.layers.map(layer => layer.id === selectedLayer.id
                ? {...layer, ...patch, id: layer.id}
                : layer),
        })
    }

    /** Appliquer une nouvelle valeur à la couche nuageuse sélectionnée. */
    const setLayerValue = (key, scale = 1) => event => {
        const rawValue = getCloudControlValue(event)
        if (rawValue === '' || rawValue === null || rawValue === undefined || !Number.isFinite(Number(rawValue))) {
            return
        }

        updateLayer({[key]: Number(rawValue) / scale})
    }

    /** Ajouter le type sélectionné si la limite de quatre couches le permet. */
    const addLayer = kind => {
        if (!Object.hasOwn(CLOUD_KINDS, kind) || cloud.layers.length >= MAX_CLOUD_LAYERS) {
            return
        }

        const seed = nextCloudLayerSeed(cloud.layers)
        const layer = makeCloudLayer(kind, seed)
        onUpdate({scene: 'custom', layers: [...cloud.layers, layer]})
        setSelectedLayerId(layer.id)
        setSelectedKind(kind)
    }

    /** Supprimer la couche déposée et conserver une sélection valide. */
    const removeLayer = layerId => {
        const layer = cloud.layers.find(candidate => candidate.id === layerId)
        if (!layer) {
            return
        }

        const layers = cloud.layers.filter(candidate => candidate.id !== layerId)
        onUpdate({scene: 'custom', layers})
        setSelectedKind(layer.kind)
        setSelectedLayerId(currentId => currentId === layerId ? (layers.at(-1)?.id ?? '') : currentId)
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
        onUpdate({scene: scene.scene, layers: scene.layers})
        setSelectedLayerId(scene.layers[0]?.id ?? '')
    }

    /** Enregistrer un réglage général du rendu des nuages. */
    const setSetting = (key, value) => onUpdate({[key]: value})

    return (
        <div className="weather-settings-content cloud-settings-content">
            <WaCard className="weather-settings-card" appearance="plain">
                <div className="weather-settings-controls">
                    <WaSelect
                        label="Scène nuageuse"
                        label-at-start
                        value={cloud.scene}
                        onChange={setScene}
                    >
                        {cloud.scene === 'custom' && <WaOption value="custom">Personnalisé</WaOption>}
                        {Object.entries(CLOUD_SCENES).map(([sceneName, scene]) => (
                            <WaOption key={sceneName} value={sceneName}>{scene.label}</WaOption>
                        ))}
                    </WaSelect>
                    <WaSelect
                        label="Qualité de rendu"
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
                        width-auto
                        checked={cloud.playing}
                        onChange={event => setSetting('playing', event?.target?.checked === true)}
                    >
                        {UI_ACTIONS.animateClouds.label}
                    </WaSwitch>
                    <CloudSlider
                        label="Vitesse d'animation"
                        value={cloud.speed}
                        minimum={0}
                        maximum={30}
                        step={0.25}
                        unit="×"
                        onChange={event => setSetting('speed', Number(getCloudControlValue(event)))}
                    />
                    <WaSwitch
                        size="xs"
                        label-at-start
                        width-auto
                        checked={cloud.shadows}
                        onChange={event => setSetting('shadows', event?.target?.checked === true)}
                    >
                        {UI_ACTIONS.enableCloudShadows.label}
                    </WaSwitch>
                    <CloudSlider
                        label="Azimut du soleil"
                        value={cloud.sunAzimuth}
                        minimum={0}
                        maximum={360}
                        step={1}
                        unit="°"
                        onChange={event => setSetting('sunAzimuth', Number(getCloudControlValue(event)))}
                    />
                    <CloudSlider
                        label="Élévation du soleil"
                        value={cloud.sunElevation}
                        minimum={5}
                        maximum={85}
                        step={1}
                        unit="°"
                        onChange={event => setSetting('sunElevation', Number(getCloudControlValue(event)))}
                    />
                </div>
            </WaCard>

            <WaDivider className="weather-settings-divider"/>

            <WaCard className="weather-settings-card" appearance="plain">
                <div className="weather-settings-controls">
                    <div className="cloud-layer-lists">
                        <section className="cloud-layer-list-panel" aria-labelledby="cloud-layer-choices-title">
                            <h4 id="cloud-layer-choices-title">Types de nuages</h4>
                            <ul
                                className="cloud-layer-list"
                                data-drop-active={dropTarget === 'choices'}
                                aria-label="Types de nuages disponibles"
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
                            <p className="cloud-layer-list-hint">
                                {cloud.layers.length >= MAX_CLOUD_LAYERS
                                    ? `Maximum : ${MAX_CLOUD_LAYERS} couches.`
                                    : 'Faites glisser un type de nuage dans la liste pour l’ajouter.'}
                            </p>
                        </section>
                        <section className="cloud-layer-list-panel" aria-labelledby="cloud-layer-active-title">
                            <h4 id="cloud-layer-active-title">
                                Couches actives <span>{cloud.layers.length} / {MAX_CLOUD_LAYERS}</span>
                            </h4>
                            <ul
                                className="cloud-layer-list"
                                data-drop-active={dropTarget === 'layers'}
                                aria-label="Couches nuageuses sélectionnées"
                                onDragOver={allowLayerDrop}
                                onDrop={handleLayerDrop}
                            >
                                {cloud.layers.map((layer, index) => (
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
                                            <span>Couche {index + 1} · {CLOUD_KINDS[layer.kind].label}</span>
                                            <small>{layer.enabled ? 'Activée' : 'Désactivée'}</small>
                                        </button>
                                    </li>
                                ))}
                                {cloud.layers.length === 0 && (
                                    <li className="cloud-layer-list-empty">Déposez un type de nuage ici.</li>
                                )}
                            </ul>
                            <p className="cloud-layer-list-hint">
                                Faites glisser une couche vers les types de nuages pour la supprimer.
                            </p>
                        </section>
                    </div>
                    <h4 className="cloud-layer-settings-title">Réglages de la couche</h4>
                    {!selectedLayer && (
                        <p className="cloud-empty-state">
                            Ajoutez une couche à la liste pour régler ses paramètres.
                        </p>
                    )}
                    <WaSwitch
                        size="xs"
                        label-at-start
                        width-auto
                        disabled={!selectedLayer}
                        checked={selectedLayer?.enabled === true}
                        onChange={event => updateLayer({enabled: event?.target?.checked === true})}
                    >
                        {UI_ACTIONS.enableSelectedCloudLayer.label}
                    </WaSwitch>
                    <WaSelect
                        label="Type de nuage"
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
                        label="Direction du vent"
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
                                onChange={setLayerValue(field.key, units.valueScale)}
                            />
                        )
                    })}
                </div>
            </WaCard>
        </div>
    )
}
