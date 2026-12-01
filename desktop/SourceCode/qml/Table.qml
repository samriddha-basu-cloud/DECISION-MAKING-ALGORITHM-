import QtQuick 2.15
import QtQuick.Controls 2.15


Popup{
    id:popup
    visible: maximize
    padding: 0
    onClosed:  maximize = false;
    property bool maximize : false
    property var minimizeParent
    property var maximizeParent
    property alias model :tableView.model
    property var tableView : root.tableView
    property alias cellWidth : root.cellWidth
    property alias cellHeight : root.cellHeight
    property alias headerBgColor : root.headerBgColor
    property alias dataBgColor : root.dataBgColor
    default property alias header: useHeader.data

    function higlightCellForError(row,column){
        let item = tableView.itemAtCell(row,column)
        if(!item){
            tableView.positionViewAtCell(column,row,TableView.AlignVCenter|TableView.AlignHCenter)
            tableView.forceLayout()
            item = tableView.itemAtCell(column,row)
        }
        if(item){
            item.highlightForError = true;
            item.children[0].forceActiveFocus();
        }
    }

    Rectangle{
        id:root
        states: [
            State {
                name: "maximize"
                when: popup.visible
                PropertyChanges {
                    target: root
                    parent:popup.contentItem
                    anchors.fill: parent
                    color:"black"
                }
                PropertyChanges {
                    target: popup
                    width: maximizeParent.width
                    height: maximizeParent.height
                }
            }
            ,State {
                name: "minimize"
                when: !popup.visible
                PropertyChanges {
                    target: root
                    parent: minimizeParent
                    anchors.fill: null
                    color:"transparent"
                    width: implicitWidth > parent.width*0.8 ?  parent.width*0.8 : implicitWidth
                    height :implicitHeight < 300 ? implicitHeight : 300
                }
            }
        ]

        property var tableView : tableView
        property int cellWidth : 100
        property int cellHeight : 25
        property color headerBgColor : "cyan"
        property color dataBgColor : 'white'
        implicitWidth : Math.max( verticalHeader.width+(tableView.columns*cellWidth) , useHeader.children[0].width)
        implicitHeight : horizontalHeader.height+(tableView.rows*cellHeight)+useHeader.height


        Rectangle{
            id:useHeader
            anchors.top: parent.top
            anchors.left: parent.left
            anchors.right: parent.right
            width: children[0].width
            height: children[0].height
            color: "transparent"
        }

        Rectangle{
            anchors.top: useHeader.bottom
            anchors.left: parent.left
            anchors.right: horizontalHeader.left
            anchors.bottom: verticalHeader.top
            color: root.headerBgColor
            border.width: 1
            border.color: "black"
            visible: tableView.rows>0 && tableView.columns>0

            Row{
                spacing: 10
                anchors.centerIn: parent
                ImageButton{
                    height: parent.parent.height*0.85
                    width:height
                    source: maximize ? "qrc:/icon/minimize.svg" :"qrc:/icon/maximize.svg"
                    onClicked: popup.maximize = !popup.maximize
                }
                ImageButton{
                    height:  parent.parent.height*0.85
                    width: height
                    source:"qrc:/icon/copyAll.svg"
                    onClicked: {
                        tableView.model.copyTableToClipboard();
                    }
                }
            }
        }
        color: "black"

        HorizontalHeaderView {
            id: horizontalHeader
            reuseItems: true
            syncView: tableView
            anchors.left: verticalHeader.right
            anchors.right: parent.right
            anchors.top: useHeader.bottom
            clip:true

            property int focusColumnHeaderIndex : 0
            focus: true
            Keys.enabled: true
            Keys.onTabPressed:  setActiveFocusOnCell(0)
            Keys.onBacktabPressed: setActiveFocusOnCell(1);
            function setActiveFocusOnCell(type){
                // type = 0 tab ,1 backtab , 2 up , 3 down
                let newFocusHeaderColumnIndex  = focusColumnHeaderIndex
                let oldFocusHeaderColumnIndex = focusColumnHeaderIndex

                if(type===0){ // tab
                    newFocusHeaderColumnIndex =  newFocusHeaderColumnIndex+1
                    if(newFocusHeaderColumnIndex==columns){
                        newFocusHeaderColumnIndex = 0;
                    }
                }
                else if(type===1){ // backtab
                    newFocusHeaderColumnIndex =  newFocusHeaderColumnIndex-1
                    if(newFocusHeaderColumnIndex<0){
                        newFocusHeaderColumnIndex = columns-1
                    }
                }

                focusColumnHeaderIndex = newFocusHeaderColumnIndex
                //console.log("currentFocus on ",focusColumnHeaderIndex)
                let item = horizontalHeader.itemAtCell(focusColumnHeaderIndex,0);
                if(!item){
                    tableView.positionViewAtCell(focusColumnHeaderIndex,0,TableView.AlignVCenter|TableView.AlignHCenter)
                    forceLayout()
                    item = horizontalHeader.itemAtCell(focusColumnHeaderIndex,0);
                }
                if(!item) focusColumnHeaderIndex = oldFocusHeaderColumnIndex
                else item.children[0].forceActiveFocus();
            }


            delegate: Rectangle{
                implicitWidth: 130
                implicitHeight  : root.cellHeight
                color: root.headerBgColor
                border.width: hheaderInput.activeFocus ? 2 : 1
                border.color: hheaderInput.activeFocus ? "magenta" : "black"
                TextInput{
                    id:hheaderInput
                    anchors.centerIn: parent
                    width: parent.width-2*parent.border.width
                    height: parent.height-2*parent.border.width
                    text:display
                    horizontalAlignment: Text.AlignHCenter
                    verticalAlignment: Text.AlignVCenter
                    clip:true
                    font.pointSize: 12
                    wrapMode: TextInput.Wrap
                    Keys.onPressed: function(keyEvent){
                        if (keyEvent.key === Qt.Key_V && keyEvent.modifiers & Qt.ControlModifier) {
                            keyEvent.accepted = tableView.model.pasteHeaderDataFronClipboard(index,Qt.Horizontal);
                        }
                    }
                    onTextChanged: {
                        tableView.model.setHeaderData(index,Qt.Horizontal,text);
                    }
                    onActiveFocusChanged: {
                        if(activeFocus) {
                            horizontalHeader.focusColumnHeaderIndex = index;
                            cursorPosition = text.length
                        }
                        else{
                            if(text==="")
                                tableView.model.setHeaderData(index,Qt.Horizontal,"null");
                            cursorPosition = 0
                        }
                    }
                }
            }
        }


        VerticalHeaderView {
            id: verticalHeader
            syncView: tableView
            reuseItems: true
            anchors.left: parent.left
            anchors.top: horizontalHeader.bottom
            clip:true

            property int focusRowHeaderIndex : 0
            focus: true
            Keys.enabled: true
            Keys.onTabPressed:  setActiveFocusOnCell(0)
            Keys.onBacktabPressed: setActiveFocusOnCell(1);
            function setActiveFocusOnCell(type){
                // type = 0 tab ,1 backtab , 2 up , 3 down
                let newFocusHeaderRowIndex  = focusRowHeaderIndex
                let oldFocusHeaderRowIndex = focusRowHeaderIndex

                if(type===0){ // tab
                    newFocusHeaderRowIndex =  newFocusHeaderRowIndex+1
                    if(newFocusHeaderRowIndex==rows){
                        newFocusHeaderRowIndex = 0;
                    }
                }
                else if(type===1){ // backtab
                    newFocusHeaderRowIndex =  newFocusHeaderRowIndex-1
                    if(newFocusHeaderRowIndex<0){
                        newFocusHeaderRowIndex = rows-1
                    }
                }

                focusRowHeaderIndex = newFocusHeaderRowIndex
                //console.log("currentFocus on ",focusRowHeaderIndex)
                let item = verticalHeader.itemAtCell(0,focusRowHeaderIndex);
                if(!item){
                    tableView.positionViewAtCell(0,focusRowHeaderIndex,TableView.AlignVCenter|TableView.AlignHCenter)
                    forceLayout()
                    item = verticalHeader.itemAtCell(0,focusRowHeaderIndex);
                }
                if(!item) focusRowHeaderIndex = oldFocusHeaderRowIndex
                else item.children[0].forceActiveFocus();
            }

            delegate: Rectangle{
                implicitWidth: 130
                implicitHeight  : root.cellHeight
                color: root.headerBgColor
                border.width: vheaderInput.activeFocus ? 2 : 1
                border.color: vheaderInput.activeFocus ? "magenta" : "black"
                TextInput{
                    id:vheaderInput
                    anchors.centerIn: parent
                    width: parent.width-2*parent.border.width
                    height: parent.height-2*parent.border.width
                    text:display
                    horizontalAlignment: Text.AlignHCenter
                    verticalAlignment: Text.AlignVCenter
                    clip:true
                    font.pointSize: 12
                    wrapMode: TextInput.Wrap
                    Keys.onPressed: function(keyEvent){
                        if (keyEvent.key === Qt.Key_V && keyEvent.modifiers & Qt.ControlModifier) {
                            keyEvent.accepted = tableView.model.pasteHeaderDataFronClipboard(index,Qt.Vertical);
                        }
                    }
                    onTextChanged: {
                        tableView.model.setHeaderData(index,Qt.Vertical,text);
                    }
                    onActiveFocusChanged: {
                        if(activeFocus) {
                            verticalHeader.focusRowHeaderIndex = index;
                            cursorPosition = text.length
                        }
                        else{
                            if(text==="")
                                tableView.model.setHeaderData(index,Qt.Vertical,"null");
                            cursorPosition = 0
                        }
                    }
                }
            }
        }


        TableView {
            id:tableView
            reuseItems: true
            anchors.top: horizontalHeader.bottom
            anchors.left: verticalHeader.right
            anchors.right: parent.right
            anchors.bottom: parent.bottom
            clip:true
            columnWidthProvider : function(){ return root.cellWidth; }


            property int focusRowIndex : 0
            property int focusColumnIndex:0
            focus: true
            Keys.enabled: true
            Keys.onTabPressed:  setActiveFocusOnCell(0)
            Keys.onBacktabPressed: setActiveFocusOnCell(1);
            Keys.onUpPressed:  setActiveFocusOnCell(2)
            Keys.onDownPressed:  setActiveFocusOnCell(3)
            function setActiveFocusOnCell(type){
                // type = 0 tab ,1 backtab , 2 up , 3 down
                let newFocusColumnIndex  = focusColumnIndex
                let newFocusRowIndex = focusRowIndex
                let oldFocusColumnIndex = focusColumnIndex
                let oldFocusRowIndex = focusRowIndex

                if(type===0){ // tab
                    newFocusColumnIndex =  focusColumnIndex+1
                    if(newFocusColumnIndex==columns){
                        newFocusColumnIndex = 0;
                        newFocusRowIndex = focusRowIndex+1;
                        if(newFocusRowIndex==rows){
                            newFocusRowIndex = 0;
                        }
                    }
                }
                else if(type===1){ // backtab
                    newFocusColumnIndex =  focusColumnIndex-1
                    if(newFocusColumnIndex<0){
                        newFocusColumnIndex = tableView.columns-1;
                        newFocusRowIndex = focusRowIndex-1;
                        if(newFocusRowIndex<0){
                            newFocusRowIndex = tableView.rows-1;
                        }
                    }
                }
                else if(type===2){ // up
                    newFocusRowIndex = focusRowIndex-1;
                    if(newFocusRowIndex<0){
                        newFocusRowIndex = tableView.rows-1;
                    }
                }
                else if(type===3){ // down
                    newFocusRowIndex = focusRowIndex+1;
                    if(newFocusRowIndex==tableView.rows){
                        newFocusRowIndex = 0;
                    }
                }


                focusColumnIndex = newFocusColumnIndex
                focusRowIndex =newFocusRowIndex
                //console.log("setActiveFocusOnCell ",focusRowIndex,focusColumnIndex)
                let item = tableView.itemAtCell(focusColumnIndex,focusRowIndex)
                if(!item){
                    tableView.positionViewAtCell(focusColumnIndex,focusRowIndex,TableView.AlignVCenter|TableView.AlignHCenter)
                    forceLayout();
                    item = tableView.itemAtCell(focusColumnIndex,focusRowIndex)
                }
                if(!item){
                    focusColumnIndex = oldFocusColumnIndex
                    focusRowIndex = oldFocusRowIndex
                }
                else item.children[0].forceActiveFocus();
            }


            ScrollBar.horizontal: ScrollBar {
                height: 10
                contentItem: Rectangle {
                    visible: root.implicitWidth > root.width
                    color: "#b300ffff"
                }
            }
            ScrollBar.vertical: ScrollBar {
                width: 10
                contentItem: Rectangle {
                    visible: root.implicitHeight > root.height
                    color: "#b300ffff"
                }
            }
            delegate: Rectangle{
                id:rectangle
                implicitWidth: tableView.columnWidthProvider()
                implicitHeight  : root.cellHeight
                border.width: dataInput.activeFocus ? 2 : 1
                border.color: dataInput.activeFocus ? "magenta" : "black"
                property bool highlightForError: false
                color : highlightForError ? "red" : root.dataBgColor
                TextInput{
                    id:dataInput
                    anchors.centerIn: parent
                    width: parent.width-2*parent.border.width
                    height: parent.height-2*parent.border.width
                    text: display
                    horizontalAlignment: Text.AlignHCenter
                    verticalAlignment: Text.AlignVCenter
                    clip:true
                    font.pointSize: 12
                    wrapMode: TextInput.Wrap
                    Keys.onPressed: function(keyEvent){
                        if (keyEvent.modifiers & Qt.ControlModifier && keyEvent.modifiers & Qt.ShiftModifier
                                && keyEvent.key=== Qt.Key_V) {
                            keyEvent.accepted = tableView.model.pasteDataFronClipboard(row,column,true);
                        }
                        else if (keyEvent.key === Qt.Key_V && keyEvent.modifiers & Qt.ControlModifier) {
                            keyEvent.accepted = tableView.model.pasteDataFronClipboard(row,column,false);
                        }
                    }

                    onActiveFocusChanged: {
                        if(activeFocus){
                            tableView.focusRowIndex = row;
                            tableView.focusColumnIndex = column;
                            cursorPosition = text.length
                        }
                        else {
                            cursorPosition = 0
                            rectangle.highlightForError = false;
                        }
                    }
                    onTextChanged: {
                        tableView.model.setData(row,column,text)
                    }

                    // validator: RegularExpressionValidator{
                    //     regularExpression: /^[01]([.]?[0-9]|[,][01])*[0-9]$/
                    // }
                }
            }
        }

        onCellHeightChanged: {
            tableView.forceLayout();
        }
        onCellWidthChanged: {
            tableView.forceLayout();
        }
    }
}

/*
vertical copy will have new line character \n
horizontal copy will have tab character \t
*/
