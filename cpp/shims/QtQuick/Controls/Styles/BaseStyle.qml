import QtQuick

QtObject {
    id: style
    property var control: null
    property Component background: null
    property Component label: null
    property Component panel: null
    property Component handle: null
    property Component groove: null
    property Component progress: null
    property Component indicator: null
    property Component dropDownButton: null
    property Component itemDelegate: null
    property Component frame: null
    property int padding: 0
    property color textColor: "#ffffff"
    property color backgroundColor: "transparent"
    property color placeholderTextColor: "#94a3b8"
    property color selectedTextColor: "#ffffff"
    property color selectionColor: "#38bdf8"
    property font font: Qt.font({ family: "sans-serif", pixelSize: 14 })
    property bool renderType: false
}
