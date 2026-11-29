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
        UnknownStatus = -1,
        NoMedia = 0,
        Loading = 1,
        LoadingMedia = 1,
        Loaded = 2,
        LoadedMedia = 2,
        Stalled = 3,
        StalledMedia = 3,
        Buffering = 4,
        BufferingMedia = 4,
        Buffered = 5,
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

    readonly property string playerId: "p" + Math.floor(Math.random() * 1000000000)

    property url source: ""
    property var playlist: null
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
    property alias status: player.mediaStatus
    readonly property int availability: 0
    readonly property QtObject metaData: QtObject {}
    property int position: 0
    property int duration: 0
    property bool hasVideo: false
    property bool hasAudio: false
    property int error: 0
    property string errorString: ""
    property int activeAudioTrack: 0
    property int activeVideoTrack: 0
    property int activeSubtitleTrack: -1
    readonly property var audioTracks: []
    readonly property var videoTracks: []
    readonly property var subtitleTracks: []
    readonly property bool seekable: true
    readonly property real bufferProgress: 1.0

    signal errorOccurred(int error, string errorString)
    signal paused()
    signal stopped()

    function activeSource() {
        const s = source.toString()
        if (s !== "") return s
        if (playlist && playlist.currentItemSource) {
            const ps = playlist.currentItemSource.toString()
            if (ps !== "") return ps
        }
        return ""
    }

    function sendBridge(action, extra) {
        const payload = Object.assign({
            id: playerId,
            action: action,
            source: activeSource(),
            playlistSource: playlist && playlist.playlistSource ? playlist.playlistSource.toString() : "",
            playbackMode: playlist ? playlist.playbackMode : 0,
            loops: loops,
            playbackRate: playbackRate,
            muted: audioOutput && "muted" in audioOutput ? audioOutput.muted : muted,
            volume: audioOutput && "volume" in audioOutput ? audioOutput.volume : volume
        }, extra || {})
        console.log("__QMLBOX_MEDIA__:" + JSON.stringify(payload))
    }

    onSourceChanged: {
        syncVideoOutput()
        if (autoPlay && activeSource() !== "")
            play()
    }

    onVideoOutputChanged: syncVideoOutput()
    onLoopsChanged: if (playing) sendBridge("props")
    onPlaybackRateChanged: if (playing) sendBridge("props")
    onMutedChanged: if (playing) sendBridge("props")
    onVolumeChanged: if (playing) sendBridge("props")

    function syncVideoOutput() {
        if (!videoOutput)
            return
        if ("source" in videoOutput && typeof videoOutput.source !== "object")
            videoOutput.source = activeSource()
        if ("mediaPlayerId" in videoOutput)
            videoOutput.mediaPlayerId = playerId
    }

    function play() {
        const uri = activeSource()
        const pl = playlist && playlist.playlistSource ? playlist.playlistSource.toString() : ""
        if (uri === "" && pl === "")
            return
        syncVideoOutput()
        const isImage = uri !== "" && /\.(gif|png|jpe?g|webp|avif|svg|bmp|ico)(\?|#|$)/i.test(uri)
        const isAudio = uri !== "" && /\.(mp3|wav|oga|aac|m4a|flac|opus)(\?|#|$)/i.test(uri)
        hasVideo = !isAudio
        hasAudio = !isImage
        mediaStatus = 2
        playbackState = 1

        if (!isImage) {
            if (videoOutput && "mediaActive" in videoOutput)
                videoOutput.mediaActive = true
            sendBridge("play")
        } else if (videoOutput && "mediaActive" in videoOutput) {
            videoOutput.mediaActive = false
        }
    }

    function pause() {
        if (playbackState === 1) {
            playbackState = 2
            sendBridge("pause")
            paused()
        }
    }

    function stop() {
        playbackState = 0
        position = 0
        if (videoOutput && "mediaActive" in videoOutput)
            videoOutput.mediaActive = false
        sendBridge("stop")
        stopped()
    }

    function setPosition(pos) {
        position = pos
        sendBridge("seek", { position: pos })
    }

    function seek(pos) {
        setPosition(pos)
    }

    Component.onDestruction: sendBridge("dispose")
}
