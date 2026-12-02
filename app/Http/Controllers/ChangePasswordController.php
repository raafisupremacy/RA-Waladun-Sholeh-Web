<?php

namespace App\Http\Controllers;

use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

class ChangePasswordController extends Controller
{
    public function edit(): Response
    {
        return Inertia::render('Auth/ChangePassword');
    }

    public function update(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'current_password' => ['required', 'current_password'],
            'password' => ['required', 'string', 'min:8', 'regex:/[0-9]/', 'confirmed'],
        ]);
        $request->user()->forceFill([
            'password' => Hash::make($data['password']),
            'must_change_password' => false,
            'remember_token' => Str::random(60),
        ])->save();
        $request->session()->regenerate();

        return redirect()->intended($this->home($request->user()));
    }

    private function home($user): string
    {
        foreach (['admin' => 'admin', 'guru' => 'guru', 'kepala_sekolah' => 'kepsek', 'orang_tua' => 'ortu'] as $role => $path) {
            if ($user->hasRole($role)) {
                return "/{$path}";
            }
        }

        return '/dashboard';
    }
}
