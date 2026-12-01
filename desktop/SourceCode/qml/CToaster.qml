import QtQuick 2.0

Rectangle {
    id: root
    readonly property real defaultTime: 3000
    property real time: defaultTime
    readonly property real fadeTime: 300
    height: message.height+6
    property bool boundWidth : message.implicitWidth < root.parent.width*0.8
    width:  boundWidth ?  message.implicitWidth+20 :  root.parent.width*0.8
    anchors.horizontalCenter: parent.horizontalCenter
    radius: 20
    opacity: 0
    color:"white"

    Text {
        id: message
        color: "red"
        wrapMode: boundWidth ? Text.NoWrap : Text.WordWrap
        font.bold: true
        horizontalAlignment: Text.AlignHCenter
        anchors {
            left: parent.left
            right: parent.right
            leftMargin: 20
            rightMargin: 20
            topMargin: 3
            bottomMargin: 3
            verticalCenter: parent.verticalCenter
        }
    }

    function toast(text, duration=3000,top=false) {
        message.text = text;
        if(top===false)
            root.y= parent.height-root.height-50
        else root.y=70

        if (typeof duration !== "undefined")
        {
            // checks if parameter was passed
            time = Math.max(duration, 2 * fadeTime);
        }
        else {
            time = defaultTime;
        }
        animation.start();
    }

    SequentialAnimation on opacity {
        id: animation
        running: false

        NumberAnimation
        {
            to: 0.9
            duration: fadeTime
        }

        PauseAnimation
        {
            duration: time - 2 * fadeTime
        }

        NumberAnimation
        {
            to: 0
            duration: fadeTime
        }
    }
}
