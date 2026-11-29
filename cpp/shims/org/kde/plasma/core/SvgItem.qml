import QtQuick

Item {
    id: item
    property var svg: null
    property string elementId: ""
    readonly property size naturalSize: Qt.size(24, 24)
    implicitWidth: 24
    implicitHeight: 24
}
