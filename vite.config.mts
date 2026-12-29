/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: vite.config.mts
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-06-23
 * Last modified: 2026-12-24
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {defineConfig, type Plugin} from 'vite'
import react from '@vitejs/plugin-react'
import cesium from 'vite-plugin-cesium'
import {VitePWA} from 'vite-plugin-pwa'
import mdPlugin, {Mode} from 'vite-plugin-markdown'
import data from './public/version.json' with {type: 'json'}
import {execFile, execSync} from 'child_process'
import path from 'path'
import serveStatic from 'serve-static'

const DEV_PROXY_USER_AGENT = 'LGS1920 Studio Dev Proxy (studio@lgs1920.fr)'
const DEV_PROXY_ALLOWED_TARGETS = new Set([
    'https://photon.komoot.io:443',
    'https://wms.pcn.minambiente.it:443',
    'http://wms.pcn.minambiente.it:80',
])
const PROJECT_ROOT = import.meta.dirname

/**
 * Serve the checkout's current Git branch as uncached development metadata.
 */
const serveGitBranch = (): Plugin => ({
    name: 'serve-git-branch',
    apply: 'serve',
    configureServer({config, middlewares}) {
        middlewares.use((request, response, next) => {
            if (request.url?.split('?')[0] !== `${config.base}branch.json` || request.method !== 'GET') {
                return next()
            }

            response.setHeader('Cache-Control', 'no-store')
            response.setHeader('Content-Type', 'application/json')
            execFile('git', ['branch', '--show-current'], {cwd: PROJECT_ROOT}, (error, stdout) => {
                response.end(JSON.stringify({branch: error ? '' : stdout.trim()}))
            })
        })
    },
})

/**
 * Dev-only fallback to ensure Cesium static assets are served at /cesium/.
 * This avoids SPA fallback returning index.html for Cesium JSON assets.
 */
function serveCesiumDev(): Plugin {
    return {
        name: 'serve-cesium-dev',
        apply: 'serve' as const,
        configureServer({middlewares}) {
            const _engineSource = path.resolve(PROJECT_ROOT, 'node_modules/@cesium/engine/Source')
            const _widgetsSource = path.resolve(PROJECT_ROOT, 'node_modules/@cesium/widgets/Source')

            const _serveEngine = serveStatic(_engineSource, {
                setHeaders: (res) => {
                    res.setHeader('Access-Control-Allow-Origin', '*')
                },
            })

            const _serveWidgets = serveStatic(_widgetsSource, {
                setHeaders: (res) => {
                    res.setHeader('Access-Control-Allow-Origin', '*')
                },
            })

            middlewares.use((req, res, next) => {
                if (!req.url) return next()

                if (req.url.startsWith('/cesium/Widgets/')) {
                    const _originalUrl = req.url
                    req.url = req.url.replace('/cesium/Widgets', '')
                    return _serveWidgets(req, res, (err) => {
                        req.url = _originalUrl
                        if (err) return next(err)
                        return next()
                    })
                }

                if (req.url.startsWith('/cesium/')) {
                    const _originalUrl = req.url
                    req.url = req.url.replace('/cesium', '')
                    return _serveEngine(req, res, (err) => {
                        req.url = _originalUrl
                        if (err) return next(err)
                        return next()
                    })
                }

                return next()
            })
        },
    }
}

/**
 * Dev-only PHP proxy equivalent for Vite.
 * The production proxy.php is executed by PHP, while Vite only serves public files.
 */
function serveProxyPhpDev(): Plugin {
    return {
        name: 'serve-proxy-php-dev',
        apply: 'serve' as const,
        configureServer({middlewares}) {
            middlewares.use('/proxy.php', async (req, res) => {
                if (req.method !== 'GET') {
                    res.statusCode = 405
                    res.setHeader('Content-Type', 'application/json')
                    res.end(JSON.stringify({error: 'Method not allowed.'}))
                    return
                }

                try {
                    const requestUrl = new URL(req.url ?? '', 'http://localhost')
                    const rawTargetUrl = requestUrl.searchParams.get('csurl')

                    if (!rawTargetUrl) {
                        res.statusCode = 404
                        res.setHeader('Content-Type', 'application/json')
                        res.end(JSON.stringify({error: 'Missing target URL.'}))
                        return
                    }

                    const targetUrl = new URL(rawTargetUrl)
                    requestUrl.searchParams.forEach((value, key) => {
                        if (key !== 'csurl') {
                            targetUrl.searchParams.append(key, value)
                        }
                    })

                    const targetPort = targetUrl.port || (targetUrl.protocol === 'https:' ? '443' : '80')
                    const targetKey = `${targetUrl.protocol}//${targetUrl.hostname}:${targetPort}`

                    if (!DEV_PROXY_ALLOWED_TARGETS.has(targetKey)) {
                        res.statusCode = 403
                        res.setHeader('Content-Type', 'application/json')
                        res.end(JSON.stringify({error: 'Target backend is not allowed.'}))
                        return
                    }

                    const response = await fetch(targetUrl, {
                        headers: {
                            Accept: String(req.headers.accept ?? 'application/json'),
                            'User-Agent': DEV_PROXY_USER_AGENT,
                        },
                    })
                    const body = Buffer.from(await response.arrayBuffer())

                    res.statusCode = response.status
                    res.setHeader('Cache-Control', 'no-store')
                    res.setHeader('Content-Type', response.headers.get('content-type') ?? 'application/json')
                    res.end(body)
                }
                catch (error) {
                    res.statusCode = 502
                    res.setHeader('Content-Type', 'application/json')
                    res.end(JSON.stringify({
                        error: error instanceof Error ? error.message : 'Proxy request failed.',
                    }))
                }
            })
        },
    }
}

const version = process.env.LGS_RELEASE_VERSION || data.studio
const gitTag = (() => {
    if (process.env.LGS_DEPLOYMENT_TAG) {
        return process.env.LGS_DEPLOYMENT_TAG
    }

    const _refTag = process.env.GITHUB_REF_TYPE === 'tag' ? process.env.GITHUB_REF_NAME : null
    if (_refTag) {
        return _refTag
    }

    try {
        return execSync('git describe --tags --exact-match HEAD', {encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore']}).trim()
    }
    catch {
        return execSync('git rev-parse --short HEAD', {encoding: 'utf-8'}).trim()
    }
})()

export default defineConfig({
    define: {
        __LGS_SERVICE_WORKER_VERSION__: JSON.stringify(version),
        __LGS_SERVICE_WORKER_TAG__:     JSON.stringify(gitTag),
    },
    plugins: [
        cesium(),
        serveCesiumDev(),
        serveProxyPhpDev(),
        react(),
        VitePWA({
            registerType: 'autoUpdate',
            injectRegister: false,
            strategies: 'injectManifest',
            filename: 'service-worker-pwa.js',
            srcDir: 'public',
            injectManifest: {
                injectionPoint: undefined,
                rollupFormat: 'iife',
                minify: false,
                sourcemap: false,
            },
            integration: {
                configureCustomSWViteBuild(config) {
                    config.esbuild = false
                    config.oxc = false
                    config.build = {
                        ...config.build,
                        minify: false,
                        sourcemap: false,
                    }
                },
            },
            manifest: false,
            manifestFilename: 'manifest.webmanifest',
            devOptions: {
                enabled: true,
                type: 'module',
            }
        }),
        mdPlugin({mode: [Mode.HTML, Mode.MARKDOWN]}),
        serveGitBranch()
    ],

    server: {
        allowedHosts: [
            'localhost',
            'dev.lgs1920.fr',
        ],
        host: '0.0.0.0',
        port: 5173,
        proxy: {
            '^/api/studio-backend/': {
                target: 'http://127.0.0.1:3333',
                /** Strip the preview prefix before forwarding to Elysia. */
                rewrite: (path: string) => path.slice('/api/studio-backend'.length),
            },
        },
        /** Force WebStorm (WSL) as editor for the error overlay */
        // @ts-expect-error Vite accepts this editor integration option at runtime.
        launchEditor: 'webstorm',
        // Keep 5173 fixed; scripts/start-dev.mjs prevents duplicate local launches.
        strictPort: true,
    },

    build: {
        sourcemap: true,
        minify: 'oxc',
        target: 'esnext',
        chunkSizeWarningLimit: 500000,
        outDir: `./dist/${version}`,
        rollupOptions: {
            input: {
                index:                      path.resolve(PROJECT_ROOT, 'index.html'),
                'cloud-atlas':              path.resolve(PROJECT_ROOT, 'cloud-atlas.html'),
                'external-window-bootstrap': path.resolve(PROJECT_ROOT, 'src/external-window-bootstrap.js'),
            },
            output: {
                chunkFileNames: 'assets/js/[name]-[hash].js',
                entryFileNames: chunk => chunk.name === 'external-window-bootstrap'
                    ? 'assets/js/external-window-bootstrap.js'
                    : 'assets/js/[name]-[hash].js',
                assetFileNames: ({name}) => {
                    if (name?.endsWith('.css')) {
                        return 'assets/css/[name]-[hash][extname]'
                    }
                    return 'assets/[name]-[hash][extname]'
                }
            }
        }
    },

    optimizeDeps: {
        // Pre-bundle lazy timeline dependencies so Vite applies CommonJS interop to their imports.
        include: [
            // Optimize the custom kit and icon registry together before the first Replay render.
            '@awesome.me/kit-eb5c406148/icons/kit/custom',
            '@awesome.me/webawesome/dist/components/icon/library.js',
            '@awesome.me/webawesome/dist/react',
            'interactjs',
            'react-virtualized',
        ],
    },

    resolve: {
        // Keep Web Awesome registration modules shared across app and Timeline imports.
        dedupe: [
            '@awesome.me/webawesome',
        ],
        alias: [
            {
                find: '@Utils',
                replacement: path.resolve(PROJECT_ROOT, 'src/Utils')
            },
            {
                find: '@Editor',
                replacement: path.resolve(PROJECT_ROOT, 'src/components/TracksEditor')
            },
            {
                find: '@Components',
                replacement: path.resolve(PROJECT_ROOT, 'src/components')
            },
            {
                find: '@WebComponents',
                replacement: path.resolve(PROJECT_ROOT, 'src/webcomponents')
            },
            {
                find: '@Stores',
                replacement: path.resolve(PROJECT_ROOT, 'src/core/stores')
            },
            {
                find: '@Core',
                replacement: path.resolve(PROJECT_ROOT, 'src/core')
            },
            {
                find: '@Locales',
                replacement: path.resolve(PROJECT_ROOT, 'src/locales')
            },
            {
                find: '@Assets',
                replacement: path.resolve(PROJECT_ROOT, 'src/assets')
            },
            {
                find: '@Widgets',
                replacement: path.resolve(PROJECT_ROOT, 'src/components/MainUI/widgets')
            },
            {
                find: '@Settings',
                replacement: path.resolve(PROJECT_ROOT, 'src/components/Settings')
            },
            {
                find: '@Tests',
                replacement: path.resolve(PROJECT_ROOT, 'src/__tests__')
            },
            {
                find: '@Events',
                replacement: path.resolve(PROJECT_ROOT, 'src/core/events')
            },
            {
                find: '@UI',
                replacement: path.resolve(PROJECT_ROOT, 'src/core/ui')
            },
            {
                find: '@Database',
                replacement: path.resolve(PROJECT_ROOT, 'src/core/db')
            }
        ]
    },
})
