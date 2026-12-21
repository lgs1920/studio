/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: ConsoleDiagnosticsSettings.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-21
 * Last modified: 2026-12-21
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {WaButton, WaCopyButton, WaDetails, WaDialog, WaDivider, WaIcon, WaInput, WaOption, WaPopover, WaSelect, WaSwitch} from '@awesome.me/webawesome/dist/react'
import {LGSScrollbars} from '@Components/MainUI/LGSScrollbars'
import {WEEK} from '@Core/constants'
import {UI_ACTIONS, UI_ICONS} from '@Core/ui/metadata/uiActionCatalog'
import {useEffect, useMemo, useState} from 'react'
import {useSnapshot} from 'valtio'
import './ConsoleDiagnosticsSettings.css'

const DEFAULT_DIAGNOSTICS_EMAIL = 'studio@lgs1920.fr'
// Keep room for mail clients that impose strict limits on mailto URLs.
const MAX_MAILTO_URL_LENGTH = 1800
const CONSOLE_LOG_LEVELS = Object.freeze(['debug', 'error', 'info', 'warn', 'table'])
const CONSOLE_LOG_LEVEL_OPTIONS = Object.freeze([
    {level: 'all', action: UI_ACTIONS.allConsoleLogLevels},
    {level: 'debug', action: UI_ACTIONS.debugConsoleLogLevel},
    {level: 'error', action: UI_ACTIONS.errorConsoleLogLevel},
    {level: 'info', action: UI_ACTIONS.infoConsoleLogLevel},
    {level: 'warn', action: UI_ACTIONS.warnConsoleLogLevel},
    {level: 'table', action: UI_ACTIONS.tableConsoleLogLevel},
])
const DEFAULT_CONSOLE_LOG_LEVEL_FILTER = Object.freeze({
    all: true,
    debug: false,
    error: false,
    info: false,
    warn: false,
    table: false,
})

/** Apply one log-level toggle while keeping All exclusive with specific levels. */
const updateConsoleLogLevelFilter = (currentFilter, level, enabled) => {
    if (level === 'all') {
        return {...DEFAULT_CONSOLE_LOG_LEVEL_FILTER, all: enabled}
    }
    if (!CONSOLE_LOG_LEVELS.includes(level)) {
        return currentFilter
    }

    const nextFilter = {...currentFilter, all: false, [level]: enabled}
    if (CONSOLE_LOG_LEVELS.every(consoleLevel => nextFilter[consoleLevel])) {
        return DEFAULT_CONSOLE_LOG_LEVEL_FILTER
    }
    return nextFilter
}

/** Identify the safe snapshot used by ConsoleCaptureManager for undefined values. */
const isUndefinedConsoleSnapshot = value => value !== null
    && typeof value === 'object'
    && value.type === 'undefined'
    && Object.keys(value).length === 1

/** Format a captured console argument for a text-only diagnostics cell. */
const formatConsoleArgument = value => {
    if (typeof value === 'string') {
        return value
    }
    try {
        return JSON.stringify(value, null, 2) ?? String(value)
    }
    catch {
        return String(value)
    }
}

/** Format one captured console.table cell as compact, readable text. */
const formatConsoleTableCell = value => {
    if (value === undefined || isUndefinedConsoleSnapshot(value)) {
        return ''
    }
    if (value === null || typeof value === 'string') {
        return String(value)
    }
    if (typeof value === 'object') {
        try {
            return JSON.stringify(value) ?? String(value)
        }
        catch {
            return String(value)
        }
    }
    return String(value)
}

/** Normalize captured console.table data and optional columns into a small table model. */
const buildConsoleTableModel = entry => {
    const args = entry.arguments ?? []
    const data = args[0]
    if (args.length === 0 || data === undefined || isUndefinedConsoleSnapshot(data)) {
        return {columns: [], rows: []}
    }
    const normalizeValue = value => isUndefinedConsoleSnapshot(value) ? undefined : value

    let rows
    if (data?.type === 'Map' && Array.isArray(data.entries)) {
        rows = data.entries.map(([key, value]) => ({
            index: formatConsoleTableCell(key),
            value: {Key: normalizeValue(key), Value: normalizeValue(value)},
        }))
    }
    else if (data?.type === 'Set' && Array.isArray(data.values)) {
        rows = data.values.map((value, index) => ({index: String(index), value: normalizeValue(value)}))
    }
    else if (Array.isArray(data)) {
        rows = data.map((value, index) => ({index: String(index), value: normalizeValue(value)}))
    }
    else if (data !== null && typeof data === 'object') {
        rows = Object.entries(data).map(([index, value]) => ({index, value: normalizeValue(value)}))
    }
    else {
        rows = [{index: '0', value: data}]
    }

    const availableColumns = Array.from(new Set(rows.flatMap(({value}) => {
        if (value !== null && typeof value === 'object') {
            return Array.isArray(value) ? value.map((_, index) => String(index)) : Object.keys(value)
        }
        return ['Value']
    })))
    const requestedColumns = Array.isArray(args[1]) ? args[1].map(String) : availableColumns
    const columns = requestedColumns.filter(column => availableColumns.includes(column))
    return {columns, rows}
}

/** Read one cell from a normalized console.table row. */
const getConsoleTableCell = (value, column) => {
    if (value === null || typeof value !== 'object') {
        return column === 'Value' ? value : undefined
    }
    return Array.isArray(value) ? value[Number(column)] : value[column]
}

/** Render the structured argument captured from one console.table call. */
const ConsoleTableOutput = ({entry}) => {
    const {columns, rows} = buildConsoleTableModel(entry)
    if (rows.length === 0) {
        return <p className="console-diagnostics-table-empty">{'No table data.'}</p>
    }

    return (
        <div className="console-diagnostics-captured-table-scroll-area">
            <LGSScrollbars autoHide={false} horizontal>
                <table className="console-diagnostics-captured-table" aria-label="Captured console table data">
                    <thead>
                        <tr>
                            <th scope="col">{'(index)'}</th>
                            {columns.map(column => <th key={column} scope="col">{column}</th>)}
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map(row => (
                            <tr key={row.index}>
                                <th scope="row">{row.index}</th>
                                {columns.map(column => (
                                    <td key={column}>{formatConsoleTableCell(getConsoleTableCell(row.value, column))}</td>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </LGSScrollbars>
        </div>
    )
}

/** Format a date using the local calendar fields expected by date inputs. */
const formatDateInputValue = date => [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
].join('-')

/** Format an ISO date-input value as YYYY-DD-MM for diagnostics filenames. */
const formatDiagnosticsFileDate = value => {
    const [year, month, day] = value.split('-')
    return `${year}-${day}-${month}`
}

/** Return the default inclusive date range for the last week of retained entries. */
const getDefaultDateRange = () => {
    const today = new Date()
    const start = new Date(today)
    start.setDate(start.getDate() - 7)
    return {start: formatDateInputValue(start), end: formatDateInputValue(today)}
}

/** Parse a date input value as local midnight, rejecting invalid calendar dates. */
const parseDateInputValue = value => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return null
    }
    const [year, month, day] = value.split('-').map(Number)
    const date = new Date(year, month - 1, day)
    return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
        ? date
        : null
}

/** Format a validated date input value for confirmation text. */
const formatConfirmationDate = value => parseDateInputValue(value)?.toLocaleDateString() ?? value

/** Resolve the inclusive local date range to epoch boundaries. */
const resolveDateRange = (startValue, endValue) => {
    const start = parseDateInputValue(startValue)
    const end = parseDateInputValue(endValue)
    if (!start || !end || start.getTime() > end.getTime()) {
        return null
    }

    const endExclusive = new Date(end)
    endExclusive.setDate(endExclusive.getDate() + 1)
    return {start: start.getTime(), end: endExclusive.getTime()}
}

/** Merge console batches by ID and remove entries older than the retention window. */
const mergeConsoleEntries = (existingEntries, addedEntries) => {
    const cutoff = Date.now() - WEEK * 1000
    const entriesById = new Map([...existingEntries, ...addedEntries]
        .filter(entry => Number.isFinite(entry?.timestamp) && entry.timestamp >= cutoff)
        .map(entry => [entry.id, entry]))
    return Array.from(entriesById.values()).sort((left, right) => left.timestamp - right.timestamp)
}

/** Format one timestamped console entry for an email or text export. */
const formatExportEntry = entry => {
    const output = (entry.arguments ?? []).map(formatConsoleArgument).join(' ')
    return `${new Date(entry.timestamp).toISOString()} [${String(entry.level ?? 'log').toUpperCase()}] ${output}`
}

/** Build the complete text export for a selected inclusive date range. */
const buildDiagnosticsText = (entries, startDate, endDate) => [
    'LGS1920 Studio console diagnostics',
    `Date range: ${startDate} to ${endDate} (inclusive)`,
    `Entries: ${entries.length}`,
    '',
    ...entries.map(formatExportEntry),
].join('\n')

/** Build a mailto URL with an encoded subject and body. */
const buildMailtoUrl = (recipient, subject, body) => {
    const encodedRecipient = encodeURIComponent(recipient).replace(/%40/gi, '@')
    return `mailto:${encodedRecipient}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}

/** Download selected console entries as a UTF-8 text file. */
const downloadDiagnosticsFile = (fileName, content) => {
    const file = new Blob([content], {type: 'text/plain;charset=utf-8'})
    const objectUrl = URL.createObjectURL(file)
    const link = document.createElement('a')
    link.href = objectUrl
    link.download = fileName
    link.hidden = true
    document.body.append(link)
    link.click()
    link.remove()
    globalThis.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
}

/** Open a prefilled support email, downloading a text export when the URL is too long. */
const openDiagnosticsEmailDraft = ({recipient, startDate, endDate, entries}) => {
    if (entries.length === 0) {
        return
    }

    const subject = `[Studio] Console diagnostics — ${startDate} au ${endDate}`
    const exportText = buildDiagnosticsText(entries, startDate, endDate)
    let body = `${exportText}\n`
    let mailtoUrl = buildMailtoUrl(recipient.trim(), subject, body)
    if (mailtoUrl.length > MAX_MAILTO_URL_LENGTH) {
        const startFileDate = formatDiagnosticsFileDate(startDate)
        const endFileDate = formatDiagnosticsFileDate(endDate)
        const fileDateRange = startDate === endDate
            ? startFileDate
            : `${startFileDate}-to-${endFileDate}`
        const fileName = `lgs1920-diagnostics-${fileDateRange}.txt`
        downloadDiagnosticsFile(fileName, exportText)
        body = [
            'Please attach the downloaded console diagnostics file before sending.',
            `Date range: ${startDate} to ${endDate} (inclusive)`,
            `Entries: ${entries.length}`,
        ].join('\n')
        mailtoUrl = buildMailtoUrl(recipient.trim(), subject, body)
    }

    globalThis.location.href = mailtoUrl
}

/** Render and sort the locally retained application console output. */
export const ConsoleDiagnosticsSettings = () => {
    const $debugSettings = lgs.settings.app.debug
    const debugSettings = useSnapshot($debugSettings)
    const manager = __.ui.consoleCaptureManager
    const [entries, setEntries] = useState([])
    const [sortOrder, setSortOrder] = useState('oldest')
    const [consoleLogLevelFilter, setConsoleLogLevelFilter] = useState(DEFAULT_CONSOLE_LOG_LEVEL_FILTER)
    const [isViewOpen, setIsViewOpen] = useState(false)
    const [isEmailConfirmationOpen, setIsEmailConfirmationOpen] = useState(false)
    const [defaultDateRange] = useState(getDefaultDateRange)
    const [todayDate] = useState(defaultDateRange.end)
    const [emailStartDate, setEmailStartDate] = useState(defaultDateRange.start)
    const [emailEndDate, setEmailEndDate] = useState(defaultDateRange.end)

    useEffect(() => {
        let cancelled = false
        let refreshInProgress = false
        let refreshPending = false

        /** Load persisted entries or merge the next persisted batch into the view. */
        const refresh = async addedEntries => {
            if (Array.isArray(addedEntries)) {
                setEntries(currentEntries => mergeConsoleEntries(currentEntries, addedEntries))
                return
            }
            if (refreshInProgress) {
                refreshPending = true
                return
            }
            refreshInProgress = true
            try {
                const nextEntries = await manager?.getEntries?.() ?? []
                if (!cancelled) {
                    setEntries(currentEntries => mergeConsoleEntries(nextEntries, currentEntries))
                }
            }
            catch {
                if (!cancelled) {
                    setEntries([])
                }
            }
            finally {
                refreshInProgress = false
                if (refreshPending && !cancelled) {
                    refreshPending = false
                    void refresh()
                }
            }
        }

        void refresh()
        const unsubscribe = manager?.subscribe?.(refresh)
        return () => {
            cancelled = true
            unsubscribe?.()
        }
    }, [manager])

    useEffect(() => {
        if (entries.length === 0 || typeof manager?.getEntries !== 'function') {
            return undefined
        }

        const oldestTimestamp = entries[0].timestamp
        const timeout = globalThis.setTimeout(async () => {
            try {
                const nextEntries = await manager.getEntries()
                setEntries(currentEntries => mergeConsoleEntries(nextEntries, currentEntries))
            }
            catch {
                setEntries([])
            }
        }, Math.max(0, oldestTimestamp + WEEK * 1000 - Date.now() + 1))

        return () => globalThis.clearTimeout(timeout)
    }, [entries, manager])

    /** Persist the capture preference and apply it without reloading the app. */
    const changeCapture = event => {
        const enabled = event.target.checked === true
        $debugSettings.captureConsole = enabled
        manager?.setEnabled?.(enabled)
    }

    /** Update the display order without changing stored console records. */
    const changeSortOrder = event => setSortOrder(event.target.value === 'oldest' ? 'oldest' : 'newest')

    /** Update the selected console levels and preserve the exclusive All state. */
    const changeConsoleLogLevelFilter = (level, event) => {
        const enabled = event.target.checked === true
        setConsoleLogLevelFilter(currentFilter => updateConsoleLogLevelFilter(currentFilter, level, enabled))
    }

    const emailDateRange = useMemo(
        () => resolveDateRange(emailStartDate, emailEndDate),
        [emailEndDate, emailStartDate],
    )
    const entriesInSelectedRange = useMemo(() => {
        if (!emailDateRange) {
            return []
        }
        return entries.filter(entry => entry.timestamp >= emailDateRange.start && entry.timestamp < emailDateRange.end)
    }, [emailDateRange, entries])
    const entriesMatchingLogLevels = useMemo(() => {
        if (consoleLogLevelFilter.all) {
            return entriesInSelectedRange
        }
        return entriesInSelectedRange.filter(entry => consoleLogLevelFilter[entry.level] === true)
    }, [consoleLogLevelFilter, entriesInSelectedRange])
    const hasSelectedConsoleLogLevels = consoleLogLevelFilter.all
        || CONSOLE_LOG_LEVELS.some(level => consoleLogLevelFilter[level])
    const emptyLogMessage = !emailDateRange
        ? 'A valid date range is required to view logs.'
        : hasSelectedConsoleLogLevels
            ? 'No console entries match the selected filters.'
            : 'Select at least one log level to display entries.'
    const sortedEntries = useMemo(() => [...entriesMatchingLogLevels].sort((left, right) => {
        const difference = left.timestamp - right.timestamp
        return sortOrder === 'oldest' ? difference : -difference
    }), [entriesMatchingLogLevels, sortOrder])
    const emailEntries = useMemo(
        () => [...entriesMatchingLogLevels].sort((left, right) => left.timestamp - right.timestamp),
        [entriesMatchingLogLevels],
    )
    /** Open the full-page diagnostics view. */
    const openDiagnosticsView = () => setIsViewOpen(true)

    /** Open the email confirmation for the selected date range. */
    const requestSelectedEntriesEmail = () => {
        if (!emailDateRange || emailEntries.length === 0) {
            return
        }
        setIsEmailConfirmationOpen(true)
    }

    /** Open the support email draft after the selected dates are confirmed. */
    const confirmSelectedEntriesEmail = () => {
        if (!emailDateRange || emailEntries.length === 0) {
            setIsEmailConfirmationOpen(false)
            return
        }
        openDiagnosticsEmailDraft({
            recipient: DEFAULT_DIAGNOSTICS_EMAIL,
            startDate: emailStartDate,
            endDate: emailEndDate,
            entries: emailEntries,
        })
        setIsEmailConfirmationOpen(false)
    }

    /** Close the full-page view only for its own hide request, not child popup events. */
    const closeDiagnosticsView = event => {
        if (event.target !== event.currentTarget) {
            return
        }
        setIsViewOpen(false)
    }

    /** Close the email confirmation only for its own hide request. */
    const closeEmailConfirmation = event => {
        if (event.target !== event.currentTarget) {
            return
        }
        setIsEmailConfirmationOpen(false)
    }

    return (
        <>
            <WaDetails id="console-diagnostics-settings" small name="global-settings" className="lgs--details-hoverable">
                <span slot="summary">
                    <WaIcon {...UI_ICONS.diagnostics}/>
                    {' '}
                    {'Logs'}
                </span>
                <WaDivider/>
                <div className="console-diagnostics-settings">
                    <div className="console-diagnostics-settings-row">
                        <WaSwitch label-at-start
                                  size="xs"
                                  width-auto
                                  checked={debugSettings.captureConsole === true}
                                  onChange={changeCapture}>
                            {'Enable logs'}
                        </WaSwitch>
                        <WaButton size="s"
                                  appearance="outlined"
                                  variant="neutral"
                                  onClick={openDiagnosticsView}>
                            <WaIcon slot="start" {...UI_ACTIONS.viewConsoleDiagnostics.icon}/>
                            {UI_ACTIONS.viewConsoleDiagnostics.label}
                        </WaButton>
                    </div>
                    <p>{'Saved entries remain in this browser for one week.'}</p>
                </div>
            </WaDetails>

            <WaDialog open={isViewOpen}
                      label="Logs"
                      className="console-diagnostics-full-page-dialog"
                      onWaHide={closeDiagnosticsView}>
                <div className="console-diagnostics-full-page-content">
                    <div className="console-diagnostics-full-page-controls wa-stack wa-gap-m">
                        <div className="console-diagnostics-filter-row">
                            <WaInput className="console-diagnostics-filter-control console-diagnostics-date-control"
                                     label="From"
                                     label-at-start
                                     size="xs"
                                     appearance="filled"
                                     type="date"
                                     max={emailEndDate}
                                     value={emailStartDate}
                                     onInput={event => setEmailStartDate(event.target.value)}/>
                            <WaInput className="console-diagnostics-filter-control console-diagnostics-date-control"
                                     label="To"
                                     label-at-start
                                     size="xs"
                                     appearance="filled"
                                     type="date"
                                     min={emailStartDate}
                                     max={todayDate}
                                     value={emailEndDate}
                                     onInput={event => setEmailEndDate(event.target.value)}/>
                            <WaSelect className="console-diagnostics-filter-control console-diagnostics-sort-control"
                                      label="Sort by"
                                      label-at-start
                                      size="s"
                                      value={sortOrder}
                                      onChange={changeSortOrder}>
                                <WaOption value="oldest">{'Older first'}</WaOption>
                                <WaOption value="newest">{'Newer first'}</WaOption>
                            </WaSelect>
                            <WaButton size="s"
                                      appearance="outlined"
                                      variant="brand"
                                      disabled={!emailDateRange || emailEntries.length === 0}
                                      onClick={requestSelectedEntriesEmail}>
                                <WaIcon slot="start" {...UI_ACTIONS.sendConsoleDiagnosticsToSupport.icon}/>
                                {UI_ACTIONS.sendConsoleDiagnosticsToSupport.label}
                            </WaButton>
                        </div>
                    </div>
                    <div className="console-diagnostics-full-page-scroll-area">
                        <LGSScrollbars autoHide={false}>
                            <table className="console-diagnostics-table" aria-label="Saved logs">
                                <colgroup>
                                    <col className="console-diagnostics-date-column"/>
                                    <col className="console-diagnostics-level-column"/>
                                    <col/>
                                    <col className="console-diagnostics-actions-column"/>
                                </colgroup>
                                <thead>
                                    <tr>
                                        <th scope="col">
                                            <div className="console-diagnostics-column-heading">{'Date'}</div>
                                        </th>
                                        <th scope="col">
                                            <div className="console-diagnostics-column-heading console-diagnostics-level-heading">
                                                <span>{'Level'}</span>
                                                <WaButton id="console-log-level-filter-trigger"
                                                          size="xs"
                                                          appearance="plain"
                                                          variant="neutral"
                                                          aria-label={UI_ACTIONS.filterConsoleLogsByLevel.label}>
                                                    <WaIcon {...UI_ACTIONS.filterConsoleLogsByLevel.icon}/>
                                                </WaButton>
                                            </div>
                                            <WaPopover for="console-log-level-filter-trigger"
                                                       placement="bottom-start"
                                                       withoutArrow>
                                                <div className="console-diagnostics-level-filter-popup">
                                                    {CONSOLE_LOG_LEVEL_OPTIONS.map(({level, action}) => (
                                                        <WaSwitch key={level}
                                                                  label-at-start
                                                                  size="xs"
                                                                  width-auto
                                                                  checked={consoleLogLevelFilter[level] === true}
                                                                  onChange={event => changeConsoleLogLevelFilter(level, event)}>
                                                            {action.label}
                                                        </WaSwitch>
                                                    ))}
                                                </div>
                                            </WaPopover>
                                        </th>
                                        <th scope="col">
                                            <div className="console-diagnostics-column-heading">{'Output'}</div>
                                        </th>
                                        <th scope="col">
                                            <div className="console-diagnostics-column-heading">{'Actions'}</div>
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {sortedEntries.length === 0
                                        ? <tr>
                                            <td colSpan={4}>
                                                <p>{emptyLogMessage}</p>
                                            </td>
                                        </tr>
                                        : sortedEntries.map(entry => (
                                            <tr key={entry.id}>
                                                <td>
                                                    <time dateTime={new Date(entry.timestamp).toISOString()}>
                                                        {new Date(entry.timestamp).toLocaleString()}
                                                    </time>
                                                </td>
                                                <td>{entry.level}</td>
                                                <td>
                                                    {entry.level === 'table'
                                                        ? <ConsoleTableOutput entry={entry}/>
                                                        : <pre className="console-diagnostics-output">
                                                            {(entry.arguments ?? []).map(formatConsoleArgument).join(' ')}
                                                        </pre>}
                                                </td>
                                                <td>
                                                    <WaCopyButton value={formatExportEntry(entry)}
                                                                  className="console-diagnostics-copy-button"
                                                                  copyLabel={UI_ACTIONS.copyConsoleEntry.label}
                                                                  successLabel={UI_ACTIONS.consoleEntryCopied.label}
                                                                  errorLabel={UI_ACTIONS.consoleEntryCopyFailed.label}>
                                                        <WaIcon slot="copy-icon" {...UI_ACTIONS.copyConsoleEntry.icon}/>
                                                        <WaIcon slot="success-icon" {...UI_ACTIONS.consoleEntryCopied.icon}/>
                                                        <WaIcon slot="error-icon" {...UI_ACTIONS.consoleEntryCopyFailed.icon}/>
                                                    </WaCopyButton>
                                                </td>
                                            </tr>
                                        ))}
                                </tbody>
                            </table>
                        </LGSScrollbars>
                    </div>
                </div>
            </WaDialog>

            <WaDialog open={isEmailConfirmationOpen}
                      label="Confirm support email"
                      className="console-diagnostics-confirmation-dialog"
                      onWaHide={closeEmailConfirmation}>
                <p>{'Open a support email draft with console entries from these selected dates?'}</p>
                <dl className="console-diagnostics-confirmation-dates">
                    <div>
                        <dt>{'From date'}</dt>
                        <dd>{formatConfirmationDate(emailStartDate)}</dd>
                    </div>
                    <div>
                        <dt>{'To date'}</dt>
                        <dd>{formatConfirmationDate(emailEndDate)}</dd>
                    </div>
                </dl>
                <div slot="footer" className="console-diagnostics-confirmation-actions">
                    <WaButton size="s" appearance="outlined" variant="neutral" onClick={closeEmailConfirmation}>
                        <WaIcon slot="start" {...UI_ACTIONS.cancel.icon}/>
                        {UI_ACTIONS.cancel.label}
                    </WaButton>
                    <WaButton size="s" variant="brand" onClick={confirmSelectedEntriesEmail}>
                        <WaIcon slot="start" {...UI_ACTIONS.sendConsoleDiagnosticsToSupport.icon}/>
                        {UI_ACTIONS.sendConsoleDiagnosticsToSupport.label}
                    </WaButton>
                </div>
            </WaDialog>
        </>
    )
}
