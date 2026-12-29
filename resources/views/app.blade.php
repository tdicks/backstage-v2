<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}">
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <meta name="theme-color" content="#22395a">
        <meta name="app-build" content="{{ \App\Support\AppBuild::id() }}">
        @if ($live = \App\Support\Sheet\LiveConfig::forBrowser())
            <meta name="app-live" content="{{ json_encode($live) }}">
        @endif
        <meta name="apple-mobile-web-app-capable" content="yes">
        <meta name="apple-mobile-web-app-title" content="Backstage">
        <meta name="apple-mobile-web-app-status-bar-style" content="default">
        <link rel="manifest" href="/manifest.webmanifest">
        <link rel="icon" href="/icons/icon-192.png" type="image/png">
        <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">
        <title>{{ config('app.name', 'Backstage') }}</title>
        {{-- Shows before the app's code arrives, so a slow first load is never a white screen (agreed 2026-12-29). --}}
        <style>
            html, body { margin: 0; background: #34567f linear-gradient(180deg, #2e4d75, #34567f 18rem) no-repeat; color: #e8eef6; }
            .first-load { min-height: 100vh; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.25rem; font-family: ui-sans-serif, system-ui, sans-serif; }
            .first-load strong { font-size: 1.5rem; font-weight: 700; letter-spacing: -0.01em; }
            .first-load span { font-size: 0.875rem; color: #d3deeb; }
        </style>
        @viteReactRefresh
        @vite(['resources/css/app.css', 'resources/js/main.tsx'])
    </head>
    <body>
        <div id="app"><div class="first-load" role="status"><strong>Backstage</strong><span>Loading…</span></div></div>
    </body>
</html>
