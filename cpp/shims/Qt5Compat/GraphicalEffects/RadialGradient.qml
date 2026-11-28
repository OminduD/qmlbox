import QtQuick

Item {
    id: root
    property real horizontalOffset: 0
    property real verticalOffset: 0
    property real horizontalRadius: width / 2
    property real verticalRadius: height / 2
    property real angle: 0
    property var source: null
    property bool cached: false
    default property list<GradientStop> stops

    Canvas {
        anchors.fill: parent
        onPaint: {
            const ctx = getContext("2d")
            ctx.clearRect(0, 0, width, height)
            const cx = width / 2 + root.horizontalOffset
            const cy = height / 2 + root.verticalOffset
            const r = Math.max(1, Math.max(root.horizontalRadius, root.verticalRadius))
            const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r)
            for (let i = 0; i < root.stops.length; i++) {
                const s = root.stops[i]
                g.addColorStop(Math.max(0, Math.min(1, s.position)), s.color.toString())
            }
            ctx.fillStyle = g
            ctx.fillRect(0, 0, width, height)
        }
        onWidthChanged: requestPaint()
        onHeightChanged: requestPaint()
    }
}
