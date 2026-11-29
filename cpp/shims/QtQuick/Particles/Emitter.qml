import QtQuick

Item {
    id: emitter
    property var system: null
    property var group: "default"
    property real emitRate: 10
    property int maximumEmitted: -1
    property int lifeSpan: 1000
    property int lifeSpanVariation: 0
    property real size: 16
    property real sizeVariation: 0
    property real endSize: -1
    property var velocity: null
    property var acceleration: null
    property var shape: null
    property real startTime: 0
    property int velocityFromMovement: 0

    function burst(count, x, y) {}
    function pulse(duration) {}
}
