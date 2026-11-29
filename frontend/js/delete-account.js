(function () {
    'use strict';

    var copy = {
        en: {
            eyebrow: 'ACCOUNT & DATA',
            title: 'Delete your PlayQuor account',
            lead: 'Use this page to permanently delete your PlayQuor account and the personal data associated with it. You can use it even when the Android app is not installed.',
            before_title: 'Before you continue',
            step_1_title: 'Sign in',
            step_1_text: 'Sign in to the PlayQuor account you want to delete.',
            step_2_title: 'Confirm your identity',
            step_2_text: 'Enter your password, or authenticate with Google again for a Google-only account.',
            step_3_title: 'Delete permanently',
            step_3_text: 'The request is processed immediately and cannot be undone.',
            data_title: 'What happens to your data',
            removed_title: 'Deleted immediately',
            removed_text: 'Your account credentials, e-mail address, profile, uploaded avatar, friendships, notifications, account-linked analytics, and support or player-report records are deleted.',
            kept_title: 'Retained only in anonymized form',
            kept_text: 'Completed match records and move history are kept indefinitely for match integrity and replay availability. Your user ID and username are removed and replaced with “[deleted]”, so these records are no longer linked to your account.',
            policy_note: 'For more information, read the',
            privacy_link: 'Privacy Policy',
            loading: 'Checking your account…',
            guest_title: 'Sign in to continue',
            guest_text: 'For your security, only the account owner can submit a deletion request.',
            sign_in: 'Sign in to PlayQuor',
            signed_in_as: 'Signed in as',
            warning: 'This permanently removes your account. It cannot be restored.',
            password_label: 'Current password',
            confirm_text: 'I understand that this action is permanent and that my account cannot be recovered.',
            delete_button: 'Delete account permanently',
            google_delete_button: 'Confirm with Google and delete',
            cancel: 'Cancel and return to PlayQuor',
            success_title: 'Account deleted',
            success_text: 'Your deletion request has been completed.',
            home: 'Return to PlayQuor',
            google_title: 'Confirm your identity',
            google_text: 'Sign in with the Google account connected to PlayQuor.',
            cancel_short: 'Cancel',
            error_password: 'Enter your current password.',
            error_wrong_password: 'The password is incorrect.',
            error_google: 'Google verification failed. Please try again.',
            error_network: 'The account could not be deleted. Check your connection and try again.',
            deleting: 'Deleting account…'
        },
        ru: {
            eyebrow: 'АККАУНТ И ДАННЫЕ',
            title: 'Удаление аккаунта PlayQuor',
            lead: 'На этой странице можно навсегда удалить аккаунт PlayQuor и связанные с ним персональные данные — даже если приложение Android не установлено.',
            before_title: 'Перед удалением',
            step_1_title: 'Войдите в аккаунт',
            step_1_text: 'Авторизуйтесь в том аккаунте PlayQuor, который хотите удалить.',
            step_2_title: 'Подтвердите личность',
            step_2_text: 'Введите пароль или повторно войдите через Google, если у аккаунта нет пароля.',
            step_3_title: 'Удалите навсегда',
            step_3_text: 'Запрос выполняется сразу, отменить удаление невозможно.',
            data_title: 'Что произойдёт с данными',
            removed_title: 'Удаляется сразу',
            removed_text: 'Удаляются данные аккаунта и входа, адрес электронной почты, профиль, загруженный аватар, связи друзей, уведомления, привязанная к аккаунту аналитика, обращения в поддержку и жалобы игроков.',
            kept_title: 'Сохраняется только в обезличенном виде',
            kept_text: 'Завершённые партии и история ходов хранятся бессрочно для целостности результатов и повторов. Идентификатор и имя пользователя удаляются и заменяются на «[deleted]», поэтому записи больше не связаны с аккаунтом.',
            policy_note: 'Дополнительная информация приведена в',
            privacy_link: 'Политике конфиденциальности',
            loading: 'Проверяем аккаунт…',
            guest_title: 'Войдите, чтобы продолжить',
            guest_text: 'В целях безопасности отправить запрос на удаление может только владелец аккаунта.',
            sign_in: 'Войти в PlayQuor',
            signed_in_as: 'Вы вошли как',
            warning: 'Аккаунт будет удалён навсегда. Восстановить его невозможно.',
            password_label: 'Текущий пароль',
            confirm_text: 'Я понимаю, что это действие необратимо и аккаунт нельзя будет восстановить.',
            delete_button: 'Удалить аккаунт навсегда',
            google_delete_button: 'Подтвердить через Google и удалить',
            cancel: 'Отмена — вернуться в PlayQuor',
            success_title: 'Аккаунт удалён',
            success_text: 'Запрос на удаление выполнен.',
            home: 'Вернуться в PlayQuor',
            google_title: 'Подтвердите личность',
            google_text: 'Войдите в Google-аккаунт, связанный с PlayQuor.',
            cancel_short: 'Отмена',
            error_password: 'Введите текущий пароль.',
            error_wrong_password: 'Неверный пароль.',
            error_google: 'Не удалось подтвердить аккаунт Google. Повторите попытку.',
            error_network: 'Не удалось удалить аккаунт. Проверьте соединение и повторите попытку.',
            deleting: 'Удаляем аккаунт…'
        }
    };

    var currentUser = null;
    var deleting = false;

    function getLanguage() {
        return localStorage.getItem('quoridor-lang') === 'ru' ? 'ru' : 'en';
    }

    function t(key) {
        var lang = getLanguage();
        return copy[lang][key] || copy.en[key] || key;
    }

    function setLanguage(lang) {
        if (lang !== 'ru') lang = 'en';
        document.documentElement.lang = lang;
        document.querySelectorAll('[data-delete-i18n]').forEach(function (el) {
            var key = el.getAttribute('data-delete-i18n');
            if (copy[lang][key]) el.textContent = copy[lang][key];
        });
        document.title = lang === 'ru' ? 'Удаление аккаунта | PlayQuor' : 'Delete your account | PlayQuor';
        updateSubmitLabel();
    }

    window.setLanguage = setLanguage;

    function showOnly(id) {
        ['deleteLoading', 'deleteGuest', 'deleteForm', 'deleteSuccess'].forEach(function (stateId) {
            var el = document.getElementById(stateId);
            if (el) el.classList.toggle('hidden', stateId !== id);
        });
    }

    function showError(message) {
        var el = document.getElementById('deleteError');
        el.textContent = message;
        el.classList.remove('hidden');
    }

    function clearError() {
        var el = document.getElementById('deleteError');
        el.textContent = '';
        el.classList.add('hidden');
    }

    function updateSubmitLabel() {
        var button = document.getElementById('deleteSubmit');
        if (!button || deleting) return;
        button.textContent = currentUser && !currentUser.hasPassword ? t('google_delete_button') : t('delete_button');
    }

    function updateSubmitState() {
        var confirmed = document.getElementById('deleteConfirm').checked;
        var button = document.getElementById('deleteSubmit');
        button.disabled = !confirmed || deleting;
    }

    function renderAuthenticated(user) {
        currentUser = user;
        document.getElementById('deleteUsername').textContent = user.username || 'Player';
        document.getElementById('passwordGroup').classList.toggle('hidden', !user.hasPassword);
        showOnly('deleteForm');
        updateSubmitLabel();
        updateSubmitState();
    }

    async function loadAccount() {
        try {
            var response = await fetch('/api/auth/me', { credentials: 'same-origin' });
            var data = response.ok ? await response.json() : null;
            if (data && data.isAuthenticated && data.user) {
                renderAuthenticated(data.user);
            } else {
                showOnly('deleteGuest');
            }
        } catch {
            showOnly('deleteGuest');
        }
    }

    function loadGoogleScript() {
        if (window.google && window.google.accounts && window.google.accounts.id) return Promise.resolve();
        return new Promise(function (resolve, reject) {
            var existing = document.querySelector('script[data-playquor-google-auth]');
            if (existing) {
                existing.addEventListener('load', resolve, { once: true });
                existing.addEventListener('error', reject, { once: true });
                return;
            }
            var script = document.createElement('script');
            script.src = 'https://accounts.google.com/gsi/client';
            script.async = true;
            script.defer = true;
            script.setAttribute('data-playquor-google-auth', 'true');
            script.onload = resolve;
            script.onerror = reject;
            document.head.appendChild(script);
        });
    }

    function closeGoogleModal() {
        document.getElementById('googleReauthModal').classList.add('hidden');
        document.getElementById('googleReauthButton').innerHTML = '';
    }

    async function requestGoogleCredential() {
        try {
            await loadGoogleScript();
            var results = await Promise.all([
                fetch('/api/auth/config', { credentials: 'same-origin' }),
                fetch('/api/auth/reauth-challenge', { method: 'POST', credentials: 'same-origin' })
            ]);
            var cfg = await results[0].json();
            var challenge = await results[1].json();
            if (!results[0].ok || !results[1].ok || !cfg.googleClientId || !challenge.nonce) throw new Error('reauth unavailable');

            var modal = document.getElementById('googleReauthModal');
            var slot = document.getElementById('googleReauthButton');
            slot.innerHTML = '';
            modal.classList.remove('hidden');

            return await new Promise(function (resolve) {
                var settled = false;
                function finish(value) {
                    if (settled) return;
                    settled = true;
                    closeGoogleModal();
                    resolve(value);
                }
                document.getElementById('googleCancel').onclick = function () { finish(null); };
                modal.onclick = function (event) { if (event.target === modal) finish(null); };
                window.google.accounts.id.initialize({
                    client_id: cfg.googleClientId,
                    nonce: challenge.nonce,
                    callback: function (response) { finish(response && response.credential ? response.credential : null); }
                });
                window.google.accounts.id.renderButton(slot, { theme: 'outline', size: 'large', text: 'continue_with', width: 300 });
            });
        } catch {
            closeGoogleModal();
            return null;
        }
    }

    async function deleteAccount(body) {
        deleting = true;
        clearError();
        var button = document.getElementById('deleteSubmit');
        button.disabled = true;
        button.textContent = t('deleting');

        try {
            var response = await fetch('/api/user/account', {
                method: 'DELETE',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body)
            });
            var data = await response.json().catch(function () { return {}; });
            if (!response.ok) {
                if (response.status === 401) {
                    currentUser = null;
                    showOnly('deleteGuest');
                    return;
                }
                if (response.status === 403 && currentUser && currentUser.hasPassword) {
                    showError(t('error_wrong_password'));
                } else if (response.status === 403) {
                    showError(t('error_google'));
                } else {
                    showError(data.error || t('error_network'));
                }
                return;
            }
            currentUser = null;
            showOnly('deleteSuccess');
        } catch {
            showError(t('error_network'));
        } finally {
            deleting = false;
            updateSubmitLabel();
            updateSubmitState();
        }
    }

    async function submitDeletion(event) {
        event.preventDefault();
        if (!currentUser || deleting || !document.getElementById('deleteConfirm').checked) return;
        clearError();

        if (currentUser.hasPassword) {
            var password = document.getElementById('deletePassword').value;
            if (!password) {
                showError(t('error_password'));
                document.getElementById('deletePassword').focus();
                return;
            }
            await deleteAccount({ password: password });
            return;
        }

        var credential = await requestGoogleCredential();
        if (!credential) {
            showError(t('error_google'));
            return;
        }
        await deleteAccount({ googleCredential: credential });
    }

    function init() {
        setLanguage(getLanguage());
        document.getElementById('deleteConfirm').addEventListener('change', updateSubmitState);
        document.getElementById('deleteForm').addEventListener('submit', submitDeletion);
        loadAccount();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
