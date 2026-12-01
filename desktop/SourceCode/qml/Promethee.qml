import QtQuick.Controls 2.5
import QtQuick 2.15
import QtQuick.Controls.Material 2.3
import QtQml.Models 2.14
import QtQuick.Controls 2.15
import DMA 1.0
import QtWebView

Page
{
    id:page
    anchors.fill: parent
    PrometheeMethod{
        id:pm
        dataModel.rows:alternatives.value
        dataModel.columns: criteria.value
        dataModel.defaultDataText: "0"
        dataModel.dataListCount: decisionMakerSpinBox.value
        dataModel.currentDataIndex: 0
        dataModel.defaultHHeaderText: "Criteria"
        dataModel.defaultVHeaderText: "Alternative"
        dataModel.showHeaderIndex: true
        onErrorOccured: function(errorString){
            toaster.toast(errorString,4000);
        }
        onInvalidDataInCell: function(row,column){
            table.higlightCellForError(row,column);
        }
    }

    ScrollView {
        anchors.fill: parent
        contentWidth: page.width
        contentHeight: inputColumn.height+outputColumn.height
        clip: true
        Column{
            id:inputColumn
            spacing: 5
            padding: 5
            width: parent.width
            Row{
                spacing: 5
                MSpinLabel{
                    id:alternatives
                    text:"Alternatives"
                }
                MSpinLabel{
                    id:criteria
                    text:"Criteria"
                }
                MSpinLabel{
                    id:subGroupSpinBox
                    text:"Sub Group"
                    min:1
                }
                MSpinLabel{
                    id:decisionMakerSpinBox
                    text:"Decision Maker"
                    min:1
                }
            }   // Row End
            Line{follow:page}

            MLabel{
                autoWidth: true
                text:"Weights"
                color: "cyan"
            }
            TextArea{
                id:weightTextField
                width: page.width
                wrapMode: "WordWrap"
                implicitWidth: 40
                padding: 5
                Keys.onPressed: function(keyEvent){
                    if (keyEvent.key === Qt.Key_V && keyEvent.modifiers & Qt.ControlModifier) {
                        let pastedText = clipboard.commaFormatedText();
                        if(pastedText!==""){
                            text = pastedText;
                            keyEvent.accepted = true
                        }
                    }
                }
            }

            Row{
                spacing: 5
                MLabel{
                    autoWidth: true
                    text:"Criteria wise preference function"
                    color: "cyan"
                }
                MComboBox{
                    id:pfSelectorComboBox
                    currentIndex: 0
                    model: ["LP(u,v,max)","CLP(q,max)","CCP(σ,max)","QCP(k,max)","LCP(l,m,max)","UCP(max)"]
                    property var functions: ["LP(0.02,0.1,max)","CLP(0.1,max)","CCP(0.01,min)","QCP(0.01,max)","LCP(0.05,0.1,min)","UCP(min)"]

                    onActivated: function(index){
                        if(!multiplePfCheckBox.checked){
                            pfTextField.text = functions[index]
                        }
                        else{
                            if(pfTextField.text===""){
                                pfTextField.text  =  functions[index]
                            }
                            else{
                                pfTextField.text  =  pfTextField.text+" ,, "+ functions[index]
                            }
                        }
                    }
                }
                MCheckBox{
                    id:multiplePfCheckBox
                    checked: true
                    onCheckedChanged: {
                        if(!checked){
                            if(pfTextField.text!=="")
                                pfTextField.text = pfSelectorComboBox.functions[pfSelectorComboBox.currentIndex]
                        }
                    }
                }
            }

            TextArea{
                id:pfTextField
                width: page.width
                wrapMode: "WordWrap"
                implicitWidth: 40
                padding: 5
                Keys.onPressed: function(keyEvent){
                    if (keyEvent.key === Qt.Key_V && keyEvent.modifiers & Qt.ControlModifier) {
                        let pastedText = clipboard.doubleCommaFormatedText();
                        if(pastedText!==""){
                            text = pastedText;
                            keyEvent.accepted = true
                        }
                    }
                }
            }


            Table{
                id:table
                property int subgroup : subGroupSpinBox.value
                minimizeParent : inputColumn
                maximizeParent: page
                cellWidth : {
                    let cellWidth
                    if(subgroup<=2) cellWidth = 100
                    else cellWidth = subgroup*50
                    if(cellWidth>500)cellWidth = 500
                    return cellWidth;
                }
                model: pm.dataModel

                header:Row{
                    spacing: 5
                    height: 37
                    MLabel{
                        id: dmLabel
                        autoWidth: true
                        //                        height: parent.height*0.7
                        text:"Decision Maker Table"
                        color: "cyan"
                    }
                    MButton{
                        anchors.verticalCenter: dmLabel.verticalCenter
                        text: "Prev"
                        //                        height: parent.height*0.8
                        enabled: pm.dataModel.currentDataIndex>0
                        onClicked:  pm.dataModel.currentDataIndex--;
                    }
                    MLabel{
                        autoWidth: true
                        //                        height: parent.height*0.7
                        text:"Table "+(pm.dataModel.currentDataIndex+1)
                        color: "cyan"
                    }
                    MButton{
                        anchors.verticalCenter: dmLabel.verticalCenter
                        text: "Next"
                        //                        height: parent.height*0.8
                        enabled: pm.dataModel.currentDataIndex<decisionMakerSpinBox.value-1
                        onClicked:  pm.dataModel.currentDataIndex++;
                    }
                }
            }
        } // Input Column

        Column{
            id:outputColumn
            spacing: 5
            padding: 5
            width: parent.width
            anchors.top: inputColumn.bottom
            Line{ follow:page}
            MLabel{
                autoWidth: true
                color: "cyan"
                text: "Solution"
            }
            TextArea{
                id:outPutTextArea
                width: parent.width
                readOnly: true
                padding: 5
                wrapMode: "WordWrap"
            }
        }
    }

    HtmlView{
        id:htmlView
        method:pm
    }

    footer:Rectangle
    {
        id:footer
        anchors.bottom: parent.bottom
        width:page.width
        height: 50
        color: "#268282"

        Row
        {
            anchors.centerIn: parent
            width: parent.width*0.98
            height: parent.height*0.9
            spacing: 4
            x:2;y:2
            Button
            {
                width: implicitWidth
                height: parent.height
                text: "See example"
                font.pixelSize: 15
                onClicked:
                {
                    forceActiveFocus();
                    weightTextField.text = "0.45 , 0.11 , 0.03 , 0.17 , 0.18 , 0.06"
                    multiplePfCheckBox.checked = true
                    pfTextField.text = "LP(0.02,0.1,max) ,, CLP(0.1,max) ,, CCP(0.01,min) ,, QCP(0.01,max) ,, LCP(0.05,0.1,min) ,, UCP(min)"
                    alternatives.value = 7;
                    criteria.value = 6;
                    decisionMakerSpinBox.value = 2
                    subGroupSpinBox.value = 3
                    pm.setExampleDecisionMakerData()
                    criteria.value = 7;
                    criteria.value = 6;
                }
            }
            Button
            {
                width: implicitWidth
                height: parent.height
                text: "Calculate"
                font.pixelSize: 15
                onClicked:{
                    forceActiveFocus();
                    outPutTextArea.text = pm.calculate(alternatives.value,criteria.value,subGroupSpinBox.value,
                                                       decisionMakerSpinBox.value,
                                                       weightTextField.text,resultonlyCheckBox.checked,
                                                       !multiplePfCheckBox.checked,
                                                       pfTextField.text)
                }
            }

            Button
            {
                id:clearButton
                width: implicitWidth
                height: parent.height
                text: "Clear"
                enabled: !htmlView.visible
                font.pixelSize: 15
                onClicked:
                {
                    forceActiveFocus();
                    outPutTextArea.clear();
                    pm.dataModel.currentDataIndex=0;
                    alternatives.value = 0;
                    criteria.value = 0;
                    subGroupSpinBox.value =1;
                    decisionMakerSpinBox.value=1
                    weightTextField.clear();
                    pfTextField.clear();
                    pm.clear();
                }
            }

            Button
            {
                width: implicitWidth
                height: parent.height
                text: "Show Steps"
                enabled: !resultonlyCheckBox.checked
                font.pixelSize: 15
                onClicked : {
                    if( !htmlView.visible ){
                        if(pm.hasSteps())
                            htmlView.visible = true
                        else toaster.toast("No data found,try after calculate.",3000)
                    }
                }
            }

            Button
            {
                id:plotButon
                width: implicitWidth
                height: parent.height
                text: "Plot Graph"
                font.pixelSize: 15
                onClicked : pm.plotGraph();
            }

            CheckBox
            {
                id:resultonlyCheckBox
                width: implicitWidth
                height: parent.height*0.70
                anchors.verticalCenter : clearButton.verticalCenter
                anchors.verticalCenterOffset: 2
                text: "Result Only"
                font.bold: true
                checked: true;
                background: Rectangle{
                    color:"#80808080"
                    border.width: 1
                    border.color: "#4f5854"
                }
                Material.accent: "cyan"
                Material.foreground: "white"
            }
        }
    }

    CToaster{ id:toaster}
}
