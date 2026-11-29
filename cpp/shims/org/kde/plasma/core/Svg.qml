import QtQuick

QtObject {
    id: svg
    property string imagePath: ""
    property bool multipleImages: false
    property bool usingRenderingCache: true
    property int colorGroup: 0
    property size size: Qt.size(24, 24)
    property bool fromCurrentTheme: true

    function hasElement(elementId) { return false }
    function elementSize(elementId) { return Qt.size(24, 24) }
    function elementRect(elementId) { return Qt.rect(0, 0, 24, 24) }
}
