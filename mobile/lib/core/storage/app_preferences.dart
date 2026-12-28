import 'package:shared_preferences/shared_preferences.dart';

abstract interface class AppPreferences {
  Future<bool> hasSeenWelcome();
  Future<void> setWelcomeSeen();
  Future<bool> hasRequestedNotificationPermission();
  Future<void> setNotificationPermissionRequested();
  Future<bool> isAppLockEnabled();
  Future<void> setAppLockEnabled(bool enabled);

  /// Lần gần nhất người dùng chọn "Để sau" ở gợi ý thiết lập trên trang chủ.
  Future<DateTime?> setupPromptsDismissedAt();
  Future<void> dismissSetupPrompts(DateTime at);
  Future<int> setupPromptAsks(String step);
  Future<void> setSetupPromptAsks(String step, int count);

  /// Lần gần nhất người dùng chọn "Để sau" ở khung báo có bản mới.
  Future<DateTime?> updatePromptDismissedAt();
  Future<void> dismissUpdatePrompt(DateTime at);
}

class SharedAppPreferences implements AppPreferences {
  SharedAppPreferences({SharedPreferencesAsync? preferences})
    : _preferences = preferences ?? SharedPreferencesAsync();

  static const _welcomeSeenKey = 'welcome_seen_v1';
  static const _notificationPermissionRequestedKey =
      'notification_permission_requested_v1';
  static const _appLockEnabledKey = 'app_lock_enabled_v1';
  static const _setupPromptsDismissedKey = 'setup_prompts_dismissed_at_v1';
  static const _updatePromptDismissedKey = 'update_prompt_dismissed_at_v1';
  final SharedPreferencesAsync _preferences;

  @override
  Future<bool> hasSeenWelcome() async =>
      await _preferences.getBool(_welcomeSeenKey) ?? false;

  @override
  Future<void> setWelcomeSeen() => _preferences.setBool(_welcomeSeenKey, true);

  @override
  Future<bool> hasRequestedNotificationPermission() async =>
      await _preferences.getBool(_notificationPermissionRequestedKey) ?? false;

  @override
  Future<void> setNotificationPermissionRequested() =>
      _preferences.setBool(_notificationPermissionRequestedKey, true);

  @override
  Future<bool> isAppLockEnabled() async =>
      await _preferences.getBool(_appLockEnabledKey) ?? false;

  @override
  Future<void> setAppLockEnabled(bool enabled) =>
      _preferences.setBool(_appLockEnabledKey, enabled);

  @override
  Future<DateTime?> setupPromptsDismissedAt() async => DateTime.tryParse(
    await _preferences.getString(_setupPromptsDismissedKey) ?? '',
  );

  @override
  Future<void> dismissSetupPrompts(DateTime at) => _preferences.setString(
    _setupPromptsDismissedKey,
    at.toUtc().toIso8601String(),
  );

  @override
  Future<int> setupPromptAsks(String step) async =>
      await _preferences.getInt('setup_prompt_asks_v1_$step') ?? 0;

  @override
  Future<void> setSetupPromptAsks(String step, int count) =>
      _preferences.setInt('setup_prompt_asks_v1_$step', count);

  @override
  Future<DateTime?> updatePromptDismissedAt() async => DateTime.tryParse(
    await _preferences.getString(_updatePromptDismissedKey) ?? '',
  );

  @override
  Future<void> dismissUpdatePrompt(DateTime at) => _preferences.setString(
    _updatePromptDismissedKey,
    at.toUtc().toIso8601String(),
  );
}

class MemoryAppPreferences implements AppPreferences {
  MemoryAppPreferences({
    this.welcomeSeen = false,
    this.notificationPermissionRequested = false,
    this.appLockEnabled = false,
  });

  bool welcomeSeen;
  bool notificationPermissionRequested;
  bool appLockEnabled;

  @override
  Future<bool> hasSeenWelcome() async => welcomeSeen;

  @override
  Future<void> setWelcomeSeen() async => welcomeSeen = true;

  @override
  Future<bool> hasRequestedNotificationPermission() async =>
      notificationPermissionRequested;

  @override
  Future<void> setNotificationPermissionRequested() async =>
      notificationPermissionRequested = true;

  @override
  Future<bool> isAppLockEnabled() async => appLockEnabled;

  @override
  Future<void> setAppLockEnabled(bool enabled) async =>
      appLockEnabled = enabled;

  DateTime? setupPromptsDismissed;

  @override
  Future<DateTime?> setupPromptsDismissedAt() async => setupPromptsDismissed;

  @override
  Future<void> dismissSetupPrompts(DateTime at) async =>
      setupPromptsDismissed = at;

  final Map<String, int> setupAsks = {};

  @override
  Future<int> setupPromptAsks(String step) async => setupAsks[step] ?? 0;

  @override
  Future<void> setSetupPromptAsks(String step, int count) async =>
      setupAsks[step] = count;

  DateTime? updatePromptDismissed;

  @override
  Future<DateTime?> updatePromptDismissedAt() async => updatePromptDismissed;

  @override
  Future<void> dismissUpdatePrompt(DateTime at) async =>
      updatePromptDismissed = at;
}
