import QtQuick

QtObject {
    id: action
    property string text: ""
    property string iconName: ""
    property url iconSource: ""
    property string tooltip: ""
    property string shortcut: ""
    property bool enabled: true
    property bool visible: true
    property bool checkable: false
    property bool checked: false
    property bool separator: false
    property var children: []
    signal triggered(var source)
    function trigger() { triggered(action) }
}
