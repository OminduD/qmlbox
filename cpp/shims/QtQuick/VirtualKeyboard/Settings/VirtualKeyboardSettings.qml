pragma Singleton
import QtQuick

QtObject {
    id: settings

    readonly property url style: ""
    property url layoutPath: ""
    property string styleName: "default"
    property string locale: "en_US"
    readonly property var availableLocales: ["en_US", "en_GB"]
    property var activeLocales: ["en_US", "en_GB"]
    property bool fullScreenMode: false
    property string userDataPath: ""
    property int hwrTimeoutForAlphabetic: 500
    property int hwrTimeoutForCjk: 500
    property int inputMethodHints: 0
    property bool handwritingModeDisabled: false
    property bool defaultInputMethodDisabled: false
    property bool defaultDictionaryDisabled: false
    property int visibleFunctionKeys: 0
    property bool closeOnReturn: false
    property real keySoundVolume: 0.5
    property bool arrowKeyNavigationEnabled: false

    readonly property QtObject wordCandidateList: QtObject {
        property int autoHideDelay: 5000
        property bool alwaysVisible: false
        property bool autoCommitWord: false
    }

    function resetStyle() {
        styleName = "default"
    }

    function convertVolume(volume) {
        return volume
    }
}
