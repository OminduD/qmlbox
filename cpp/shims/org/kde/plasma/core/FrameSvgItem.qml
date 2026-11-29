import QtQuick

Item {
    id: frame
    property string imagePath: ""
    property var prefix: ""
    property int enabledBorders: 15
    property bool fromCurrentTheme: true
    property int colorGroup: 0
    readonly property QtObject margins: QtObject {
        property real left: 4
        property real top: 4
        property real right: 4
        property real bottom: 4
    }
    readonly property QtObject fixedMargins: margins
    readonly property QtObject inset: QtObject {
        property real left: 0
        property real top: 0
        property real right: 0
        property real bottom: 0
    }
    function hasElementPrefix(p) { return false }
}
