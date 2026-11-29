import QtQuick
import QtQuick.Effects

MultiEffect {
    property color minimumInput: "#00000000"
    property color maximumInput: "#ffffffff"
    property color minimumOutput: "#00000000"
    property color maximumOutput: "#ffffffff"
    property vector3d gamma: Qt.vector3d(1, 1, 1)
    property bool cached: false
}
