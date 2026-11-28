import QtQuick

QtObject {
    id: player

    enum Loops {
        Once = 1,
        Infinite = -1
    }
    enum PlaybackState {
        StoppedState = 0,
        PlayingState = 1,
        PausedState = 2
    }
    enum MediaStatus {
        NoMedia = 0,
        LoadingMedia = 1,
        LoadedMedia = 2,
        StalledMedia = 3,
        BufferingMedia = 4,
        BufferedMedia = 5,
        EndOfMedia = 6,
        InvalidMedia = 7
    }
    enum Error {
        NoError = 0,
        ResourceError = 1,
        FormatError = 2,
        NetworkError = 3,
        AccessDeniedError = 4
    }

    property url source: ""
    property var videoOutput: null
    property var audioOutput: null
    property bool autoPlay: false
    property real playbackRate: 1.0
    property int loops: 1
    property bool muted: false
    property real volume: 1.0
    property int playbackState: 0
    readonly property bool playing: playbackState === 1
    property int mediaStatus: 0
    property int position: 0
    property int duration: 0
    property bool hasVideo: false
    property bool hasAudio: false
    property int error: 0
    property string errorString: ""

    onSourceChanged: {
        syncVideoOutput()
        if (autoPlay && source.toString() !== "")
            play()
    }

    onVideoOutputChanged: syncVideoOutput()

    function syncVideoOutput() {
        if (!videoOutput)
            return
        if ("source" in videoOutput)
            videoOutput.source = source
    }

    function play() {
        const uri = source.toString()
        if (uri === "")
            return
        syncVideoOutput()
        const isImage = /\.(gif|png|jpe?g|webp|svg|bmp)(\?|#|$)/i.test(uri)
        hasVideo = isImage
        mediaStatus = 2
        playbackState = isImage ? 1 : 0
    }

    function pause() {
        if (playbackState === 1)
            playbackState = 2
    }

    function stop() {
        playbackState = 0
        position = 0
    }

    function setPosition(pos) {
        position = pos
    }
}
