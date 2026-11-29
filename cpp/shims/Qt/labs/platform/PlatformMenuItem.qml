import QtQuick

QtObject {
    property string text: ""
    property bool enabled: true
    property bool visible: true
    property bool checkable: false
    property bool checked: false
    property bool separator: false
    property string shortcut: ""
    signal triggered()
    function trigger() { triggered() }
}
