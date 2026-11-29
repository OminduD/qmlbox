pragma Singleton
import QtQuick

QtObject {
    id: ctx

    property bool focus: false
    property string locale: "en_US"
    property int inputMethodHints: 0
    property string preeditText: ""
    property bool capsLock: false
    property bool shift: false
    property bool uppercase: false
    property bool animating: false
    property var inputItem: null
    readonly property QtObject inputEngine: QtObject {
        property int inputMode: 0
        property int inputMethod: 0
        function virtualKeyClick(key, text, modifiers) {}
        function virtualKeyPress(key, text, modifiers, isAutoRepeat) { return true }
        function virtualKeyRelease(key, text, modifiers) { return true }
        function virtualKeyCancel() {}
    }

    function sendKeyClick(key, text, modifiers) {}
    function commit(text, replaceFrom, replaceLength) {}
    function clear() {}
}
