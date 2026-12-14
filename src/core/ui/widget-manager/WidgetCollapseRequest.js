/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: WidgetCollapseRequest.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-14
 * Last modified: 2026-12-14
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

/** Custom event requested by a context menu to toggle the host's collapsed layout. */
export const WIDGET_COLLAPSE_TOGGLE_EVENT = 'lgs1920-widget-collapse-toggle'

/**
 * Ask the mounted widget host to toggle its collapsed layout.
 *
 * @param {HTMLElement|null|undefined} widgetElement - Mounted widget root element.
 * @returns {boolean} Whether the collapse request event was dispatched.
 */
export const requestWidgetCollapseToggle = widgetElement => {
    const CustomEventConstructor = widgetElement?.ownerDocument?.defaultView?.CustomEvent
    if (!CustomEventConstructor) {
        return false
    }

    return widgetElement.dispatchEvent(new CustomEventConstructor(WIDGET_COLLAPSE_TOGGLE_EVENT))
}
