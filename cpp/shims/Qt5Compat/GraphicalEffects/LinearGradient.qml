import QtQuick

Item {
    id: root
    property point start: Qt.point(0, 0)
    property point end: Qt.point(0, height)
    property var source: null
    property bool cached: false
    default property list<GradientStop> stops

    Canvas {
        anchors.fill: parent
        onPaint: {
            const ctx = getContext("2d")
            ctx.clearRect(0, 0, width, height)
            const g = ctx.createLinearGradient(root.start.x, root.start.y, root.end.x, root.end.y)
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
