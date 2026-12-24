// @vitest-environment jsdom
/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: map-point-context-menu.test.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-08-30
 * Last modified: 2026-12-24
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { proxy } from 'valtio'

vi.mock('@Components/MainUI/MapPOI/openPOIEditor', () => ({
    openPOIEditor: vi.fn(),
}))

vi.mock('@Components/MainUI/widgets/openWidgetManagementDrawer', () => ({
    getManageableWidgets: vi.fn(() => []),
    openWidgetManagementDrawer: vi.fn(),
}))

vi.mock('@Core/MapPOI', () => ({
    MapPOI: class {},
}))

vi.mock('@Core/ui/MainSceneCameraPivot', () => ({
    ensureMainSceneCameraPivot: vi.fn(() => ({})),
    recenterMainSceneCameraPivot: vi.fn(() => true),
    setMainSceneCameraPivot: vi.fn(() => true),
}))

vi.mock('@Core/OrbitSettings', () => ({
    getOrbitSettings: vi.fn(() => ({})),
    setOrbitStoreSettings: vi.fn(),
}))

vi.mock('@Utils/UIToast', () => ({
    UIToast: {
        success: vi.fn(),
        warning: vi.fn(),
    },
}))

vi.mock('@Utils/UnitUtils', () => ({
    ELEVATION_UNITS: {metric: 'm'},
    UnitUtils: {
        convert: vi.fn(() => ({to: vi.fn(() => 0)})),
        formatCoordinate: vi.fn(value => `${value}`),
    },
}))

vi.mock('@awesome.me/webawesome/dist/react', () => ({
    WaButton: ({children, ...props}) => <button {...props}>{children}</button>,
    WaCopyButton: ({children, className}) => <div className={className}>{children}</div>,
    WaDivider: () => <hr/>,
    WaIcon: ({name}) => <span data-icon={name}/>,
}))

import { MapPointContextMenu } from '@Components/MainUI/context-menu/MapPointContextMenu'
import {
    ensureMainSceneCameraPivot,
    recenterMainSceneCameraPivot,
    setMainSceneCameraPivot,
} from '@Core/ui/MainSceneCameraPivot'

describe('MapPointContextMenu Replay preparation actions', () => {
    let expertEditorRoot

    const target = {
        latitude:        48.8566,
        longitude:       2.3522,
        simulatedHeight: 35,
    }

    beforeEach(() => {
        ensureMainSceneCameraPivot.mockClear()
        recenterMainSceneCameraPivot.mockClear()
        setMainSceneCameraPivot.mockClear()
        const scene = {
            canvas: {
                clientWidth:  800,
                clientHeight: 600,
                getBoundingClientRect: () => ({left: 20, top: 30, width: 1600, height: 1200}),
            },
        }
        const camera = {}
        const viewerCamera = {}
        const cropZone = {
            getBoundingClientRect: () => ({left: 120, top: 180, width: 300, height: 100}),
        }
        const cropZoneWidget = {querySelector: vi.fn(() => cropZone)}
        globalThis.lgs = {
            scene,
            camera,
            viewer: {camera: viewerCamera, scene},
            settings: {
                ui: proxy({toolbars: {opacity: 1}}),
                scene: proxy({mode: {value: 3}}),
                coordinateSystem: {current: 'decimal'},
                unitSystem: {current: 'metric'},
            },
            stores: {
                main: {
                    components: {
                        pois: {list: new Map()},
                    },
                },
                journeyEditor: proxy({
                    fixPathEditorOpen: false,
                    journey: {tracks: new Map([['track-1', {}]])},
                }),
                ui: proxy({
                    mainUI: {
                        rotate:    {running: false},
                        panorama: {active: false},
                    },
                    video: {
                        editing:     true,
                        preRecording: false,
                        cropper: {
                            presetEditor: false,
                            ratioEditor:  false,
                            widgetEditor: false,
                        },
                    },
                    widget: {
                        list:    new Map(),
                        current: {id: null},
                    },
                }),
            },
            gutter: {xs: 8},
            colors: {poiDefaultBackground: '', poiDefault: ''},
        }
        globalThis.__ = {
            convert: vi.fn(() => ({to: vi.fn(() => '0')})),
            ui: {
                cameraManager: {persistMainSceneCameraPivot: vi.fn()},
                contextMenu: {hide: vi.fn()},
                widgetManager: {
                    getWidgetConfig: vi.fn(() => ({rotate: 0})),
                    getElementById: vi.fn(() => cropZoneWidget),
                },
            },
        }
    })

    afterEach(() => {
        cleanup()
        expertEditorRoot?.remove()
        expertEditorRoot = null
        globalThis.__ = undefined
        globalThis.lgs = undefined
    })

    it('shows Location Info and Focus during Replay preparation and hides Fix Path and Resize Video', () => {
        render(
            <MapPointContextMenu
                target={target}
                menuRef={{current: null}}
                hideVideoActions
                replayPreparationActive
            />,
        )

        expect(screen.getByText('Location Info')).not.toBeNull()
        const focusItem = screen.getByText('Focus').closest('li')
        expect(focusItem?.querySelector('[data-icon="bullseye"]')).not.toBeNull()
        expect(screen.queryByText('Fix Path')).toBeNull()
        expect(screen.queryByText('Resize Video')).toBeNull()
        expect(screen.queryByText('Map Pivot here')).toBeNull()
    })

    it('centers the existing camera pivot on the crop zone and closes the context menu', () => {
        render(
            <MapPointContextMenu
                target={target}
                menuRef={{current: null}}
                hideVideoActions
                replayPreparationActive
            />,
        )

        fireEvent.click(screen.getByText('Focus'))

        expect(ensureMainSceneCameraPivot).toHaveBeenCalledWith(lgs.scene, lgs.camera)
        expect(recenterMainSceneCameraPivot).toHaveBeenCalledWith(
            lgs.scene,
            lgs.camera,
            expect.objectContaining({x: 125, y: 100}),
        )
        expect(__.ui.cameraManager.persistMainSceneCameraPivot).not.toHaveBeenCalled()
        expect(__.ui.contextMenu.hide).toHaveBeenCalledOnce()
    })

    it('persists a normal map pivot selected from the context menu', () => {
        render(<MapPointContextMenu target={target} menuRef={{current: null}}/>)

        fireEvent.click(screen.getByText('Map Pivot here'))

        expect(setMainSceneCameraPivot).toHaveBeenCalledWith(lgs.scene, lgs.camera, expect.any(Object))
        expect(__.ui.cameraManager.persistMainSceneCameraPivot).toHaveBeenCalledWith(lgs.scene, lgs.camera)
    })

    it('uses the transformed crop zone rendered inside the Expert preview', () => {
        expertEditorRoot = document.createElement('div')
        expertEditorRoot.className = 'replay-expert-editor'
        const cropperContent = document.createElement('div')
        cropperContent.className = 'replay-expert-editor__cropper-content'
        const cropWidget = document.createElement('div')
        cropWidget.setAttribute('data-widget-id', 'video-crop-zone')
        const expertCropZone = document.createElement('div')
        expertCropZone.className = 'crop-zone'
        expertCropZone.getBoundingClientRect = () => ({left: 420, top: 230, width: 300, height: 160})
        cropWidget.append(expertCropZone)
        cropperContent.append(cropWidget)
        expertEditorRoot.append(cropperContent)
        document.body.append(expertEditorRoot)

        render(
            <MapPointContextMenu
                target={target}
                menuRef={{current: null}}
                hideVideoActions
                replayPreparationActive
            />,
        )

        fireEvent.click(screen.getByText('Focus'))

        expect(__.ui.widgetManager.getElementById).not.toHaveBeenCalled()
        expect(recenterMainSceneCameraPivot).toHaveBeenCalledWith(
            lgs.scene,
            lgs.camera,
            expect.objectContaining({x: 275, y: 140}),
        )
    })

    it('hides Fix Path while the editor is already open', () => {
        lgs.stores.journeyEditor.fixPathEditorOpen = true

        render(<MapPointContextMenu target={target} menuRef={{current: null}} hideVideoActions/>)

        expect(screen.queryByText('Fix Path')).toBeNull()
    })

    it('offers Fix Path outside Replay preparation when the editor is closed and the current Journey has tracks', () => {
        render(<MapPointContextMenu target={target} menuRef={{current: null}} hideVideoActions/>)

        expect(screen.getByText('Fix Path')).not.toBeNull()
    })
})
