import QtQuick

Item {
    id: output

    enum FillMode {
        Stretch = 0,
        PreserveAspectFit = 1,
        PreserveAspectCrop = 2
    }

    property int fillMode: Image.PreserveAspectFit
    property int orientation: 0
    property url source: ""
    property rect contentRect: Qt.rect(0, 0, width, height)
    property rect sourceRect: Qt.rect(0, 0, width, height)

    readonly property bool isImageSource: /\.(gif|png|jpe?g|webp|svg|bmp)(\?|#|$)/i.test(source.toString())

    AnimatedImage {
        id: fallbackImage
        anchors.fill: parent
        source: output.isImageSource ? output.source : ""
        fillMode: output.fillMode
        visible: output.isImageSource && status === AnimatedImage.Ready
        playing: visible
        clip: true
    }
}
