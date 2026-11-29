import QtQuick

MediaPlayer {
    id: soundEffect

    enum Status {
        Null = 0,
        Loading = 1,
        Ready = 2,
        Error = 3
    }

    readonly property int status: 2
    Component.onCompleted: {
        hasVideo = false
        hasAudio = true
    }
    function isPlaying() { return playing }
}
