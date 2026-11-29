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
    property var source: ""
    property string mediaPlayerId: ""
    property bool mediaActive: false
    property int activeSlot: 0
    property int nextSlot: 0
    property rect contentRect: Qt.rect(0, 0, width, height)
    property rect sourceRect: Qt.rect(0, 0, width, height)

    readonly property bool sourceIsPlayer: source !== null && typeof source === "object" && "playerId" in source
    readonly property string sourceStr: !sourceIsPlayer && source ? source.toString() : ""
    readonly property bool isImageSource: sourceStr !== "" && /\.(gif|png|jpe?g|webp|avif|svg|bmp|ico)(\?|#|$)/i.test(sourceStr)
    readonly property string mediaBase: "file:///workspace/__qmlbox_media/" + mediaPlayerId
    readonly property bool fallbackReady: fallbackGif.status === AnimatedImage.Ready

    function attachSourcePlayer() {
        if (sourceIsPlayer) {
            source.videoOutput = output
            mediaPlayerId = source.playerId
            if (source.playing)
                mediaActive = true
        }
    }

    onSourceChanged: attachSourcePlayer()
    Component.onCompleted: attachSourcePlayer()

    AnimatedImage {
        id: directImage
        anchors.fill: parent
        source: output.isImageSource ? output.sourceStr : ""
        fillMode: output.fillMode
        visible: output.isImageSource && status === AnimatedImage.Ready
        playing: visible
        clip: true
    }

    AnimatedImage {
        id: fallbackGif
        anchors.fill: parent
        source: output.mediaActive && output.mediaPlayerId !== "" ? (output.mediaBase + "_fallback") : ""
        fillMode: output.fillMode
        visible: output.mediaActive && output.fallbackReady
        playing: visible
        cache: false
        clip: true
    }

    Image {
        id: frame0
        anchors.fill: parent
        fillMode: output.fillMode
        cache: false
        asynchronous: false
        visible: output.mediaActive && !output.fallbackReady && status === Image.Ready
        z: output.activeSlot === 0 ? 1 : 0
        clip: true
        onStatusChanged: if (status === Image.Ready) output.activeSlot = 0
    }

    Image {
        id: frame1
        anchors.fill: parent
        fillMode: output.fillMode
        cache: false
        asynchronous: false
        visible: output.mediaActive && !output.fallbackReady && status === Image.Ready
        z: output.activeSlot === 1 ? 1 : 0
        clip: true
        onStatusChanged: if (status === Image.Ready) output.activeSlot = 1
    }

    Timer {
        id: framePump
        interval: 66
        repeat: true
        running: output.mediaActive && output.mediaPlayerId !== "" && !output.isImageSource && !output.fallbackReady
        onTriggered: {
            if (output.nextSlot === 0) {
                frame0.source = ""
                frame0.source = output.mediaBase + "_0.jpg"
                output.nextSlot = 1
            } else {
                frame1.source = ""
                frame1.source = output.mediaBase + "_1.jpg"
                output.nextSlot = 0
            }
            if (!output.fallbackReady && fallbackGif.status !== AnimatedImage.Loading) {
                fallbackGif.source = ""
                fallbackGif.source = output.mediaBase + "_fallback"
            }
        }
    }
}
