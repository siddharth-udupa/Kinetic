const { AndroidConfig, withAndroidStyles } = require("expo/config-plugins")

// Android draws this overlay on top of autofilled text, even on a styled TextInput.
// Keep autofill enabled and let the field's own surface and focus ring show through.
module.exports = function withAutofillHighlight(config) {
  return withAndroidStyles(config, (config) => {
    config.modResults = AndroidConfig.Styles.assignStylesValue(config.modResults, {
      parent: AndroidConfig.Styles.getAppThemeGroup(),
      name: "android:autofilledHighlight",
      value: "@android:color/transparent",
      add: true,
    })
    return config
  })
}
