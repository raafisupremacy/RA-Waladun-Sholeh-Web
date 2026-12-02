<?php

use App\Http\Middleware\EnsureActiveAccount;
use App\Http\Middleware\EnsurePasswordChanged;
use App\Http\Middleware\HandleInertiaRequests;
use App\Http\Middleware\SecurityHeaders;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Middleware\AddLinkHeadersForPreloadedAssets;
use Illuminate\Http\Request;
use Illuminate\Session\TokenMismatchException;
use Inertia\Inertia;
use Spatie\Permission\Middleware\RoleMiddleware;
use Symfony\Component\HttpFoundation\Response;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware) {
        if ($proxies = env('TRUSTED_PROXIES')) {
            $middleware->trustProxies(at: $proxies === '*' ? '*' : array_map('trim', explode(',', $proxies)));
        }

        $middleware->web(append: [
            HandleInertiaRequests::class,
            EnsureActiveAccount::class,
            EnsurePasswordChanged::class,
            SecurityHeaders::class,
            AddLinkHeadersForPreloadedAssets::class,
        ]);
        $middleware->alias(['password.changed' => EnsurePasswordChanged::class, 'role' => RoleMiddleware::class]);
    })
    ->withExceptions(function (Exceptions $exceptions) {
        $exceptions->render(function (TokenMismatchException $exception, Request $request) {
            $message = 'Sesi Anda berakhir. Muat ulang halaman lalu coba lagi.';

            if ($request->expectsJson()) {
                return response()->json(['message' => $message], 419);
            }

            return Inertia::render('Errors/419', ['message' => $message])
                ->toResponse($request)
                ->setStatusCode(419);
        });

        $exceptions->respond(function (Response $response, Throwable $exception, Request $request) {
            $status = $response->getStatusCode();

            if ($status === 419) {
                $message = 'Sesi Anda berakhir. Muat ulang halaman lalu coba lagi.';

                if ($request->expectsJson()) {
                    return response()->json(['message' => $message], 419);
                }

                return Inertia::render('Errors/419', ['message' => $message])
                    ->toResponse($request)
                    ->setStatusCode(419);
            }

            if ($request->expectsJson()) {
                return $response;
            }

            if (in_array($status, [403, 404], true)) {
                return Inertia::render("Errors/{$status}")
                    ->toResponse($request)
                    ->setStatusCode($status);
            }

            if ($status >= 500 && ! config('app.debug')) {
                return Inertia::render('Errors/500')
                    ->toResponse($request)
                    ->setStatusCode($status);
            }

            return $response;
        });
    })->create();
