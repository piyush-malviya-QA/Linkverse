# Expo IOException Troubleshooting Guide

## Common Causes and Solutions

### 1. Cache Issues (Most Common)
```bash
# Clear all caches
npx expo start --clear

# Alternative: Clear individual caches
npx expo install --fix
rm -rf node_modules
npm install
```

### 2. Network Configuration Issues
```bash
# Use tunnel mode if local network has issues
npx expo start --tunnel

# Or use LAN mode explicitly
npx expo start --lan
```

### 3. Port Conflicts
```bash
# Use a different port
npx expo start --port 8082

# Check what's using port 8081
netstat -ano | findstr :8081
```

### 4. Development Build Issues
```bash
# Ensure you have a compatible development build
npx expo install --fix
npx expo prebuild --clean
```

### 5. App.json/Expo Configuration
Check your app.json for:
- Correct scheme configuration
- Valid bundle identifier
- Proper expo SDK version

### 6. Android/iOS Specific Issues
```bash
# For Android
adb kill-server
adb start-server

# For iOS Simulator
xcrun simctl shutdown all
xcrun simctl boot "iPhone 14"
```

### 7. Complete Reset (Nuclear Option)
```bash
# Stop all processes
npx expo start --clear
rm -rf node_modules
npm cache clean --force
npm install
npx expo start --clear
```

## Quick Commands Reference

| Issue | Command |
|-------|---------|
| Cache problems | `npx expo start --clear` |
| Network issues | `npx expo start --tunnel` |
| Port conflicts | `npx expo start --port 8082` |
| Development build | `npx expo run:android` or `npx expo run:ios` |
| Complete reset | Delete node_modules → npm install → expo start --clear |

## Prevention Tips

1. **Regular cache clearing**: Run `npx expo start --clear` occasionally
2. **Keep dependencies updated**: Run `npx expo install --fix` regularly
3. **Use stable network**: Avoid switching between WiFi networks during development
4. **Proper project structure**: Ensure app.json and package.json are properly configured
