import QtQuick

QtObject {
    id: particleNode
    property var system: null
    property url source: ""
    property color color: "#ffffff"
    property real colorVariation: 0
    property real alpha: 1.0
    property real alphaVariation: 0
    property bool colorTable: false
    property bool entryEffect: false
    property real rotation: 0
    property real rotationVariation: 0
    property real rotationVelocity: 0
    property real rotationVelocityVariation: 0
    property var groups: []
    property var sizeTable: null
    property var opacityTable: null
}
