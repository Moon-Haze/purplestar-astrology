package {
    import flash.display.Sprite;
    import flash.display.Loader;
    import flash.events.Event;
    import flash.events.InvokeEvent;
    import flash.events.IOErrorEvent;
    import flash.filesystem.File;
    import flash.filesystem.FileMode;
    import flash.filesystem.FileStream;
    import flash.system.ApplicationDomain;
    import flash.system.LoaderContext;
    import flash.utils.ByteArray;
    import flash.utils.getTimer;
    import flash.desktop.NativeApplication;

    /**
     * 文墨天机 PC 2.0.15 高速 TSV 批量预言机。
     * 启动参数：adl64.exe batch-app.xml -- <in.tsv> <out-samples.tsv> <out-palaces.tsv> <log.txt>
     * 输入 TSV 每行：id\tyear\tmonth\tday\thour\tsex\tlunarMonth\tlunarDay\tisLeap\tyearGan\tyearZhi\thourZhi
     */
    public class BatchOracle extends Sprite {
        private var inName:String = "";
        private var outSamplesName:String = "";
        private var outPalacesName:String = "";
        private var logName:String = "batch.log";
        private var invoked:Boolean = false;
        private var swfLoaded:Boolean = false;

        private function appFile(name:String):File {
            return new File(File.applicationDirectory.resolvePath(name).nativePath);
        }

        private function writeLogAndExit(msg:String, code:int):void {
            try {
                var lf:File = appFile(logName);
                var ls:FileStream = new FileStream();
                ls.open(lf, FileMode.WRITE);
                ls.writeUTFBytes(msg + "\n");
                ls.close();
            } catch (e:Error) {}
            NativeApplication.nativeApplication.exit(code);
        }

        public function BatchOracle() {
            NativeApplication.nativeApplication.addEventListener(InvokeEvent.INVOKE, onInvoke);
            try {
                var swfFile:File = appFile("ZWDesktop.swf");
                var fs:FileStream = new FileStream();
                fs.open(swfFile, FileMode.READ);
                var bytes:ByteArray = new ByteArray();
                fs.readBytes(bytes);
                fs.close();

                var loader:Loader = new Loader();
                loader.contentLoaderInfo.addEventListener(Event.COMPLETE, onLoaded);
                loader.contentLoaderInfo.addEventListener(IOErrorEvent.IO_ERROR, function(e:IOErrorEvent):void {
                    writeLogAndExit("IO_ERROR: " + e.text, 1);
                });
                var ctx:LoaderContext = new LoaderContext(false, ApplicationDomain.currentDomain);
                ctx.allowCodeImport = true;
                loader.loadBytes(bytes, ctx);
            } catch (err:Error) {
                writeLogAndExit("BOOT ERROR: " + err.getStackTrace(), 1);
            }
        }

        private function onInvoke(e:InvokeEvent):void {
            if (invoked) return;
            invoked = true;
            if (e.arguments && e.arguments.length >= 4) {
                inName = String(e.arguments[0]);
                outSamplesName = String(e.arguments[1]);
                outPalacesName = String(e.arguments[2]);
                logName = String(e.arguments[3]);
            }
            maybeRun();
        }

        private function onLoaded(e:Event):void {
            swfLoaded = true;
            maybeRun();
        }

        private function formatStars(arr:Array, gcs:*, sbLabels:Array, shLabels:Array):String {
            if (!arr || arr.length == 0) return "";
            var parts:Array = [];
            for (var i:int = 0; i < arr.length; i++) {
                var st:* = arr[i];
                var nm:String = String(gcs.getStar(st.nameIndex, true));
                var br:String = (st.brightness > 0 && sbLabels && sbLabels[st.brightness]) ? String(sbLabels[st.brightness]) : "";
                var sh:String = (st.h4_SN > 0 && shLabels && shLabels[st.h4_SN]) ? String(shLabels[st.h4_SN]) : "";
                var lx:String = (st.ziHua_LiXin > 0 && shLabels && shLabels[st.ziHua_LiXin]) ? String(shLabels[st.ziHua_LiXin]) : "";
                var xx:String = (st.ziHua_XiangXin > 0 && shLabels && shLabels[st.ziHua_XiangXin]) ? String(shLabels[st.ziHua_XiangXin]) : "";
                parts.push(st.nameIndex + ":" + nm + ":" + br + ":" + sh + ":" + lx + ":" + xx);
            }
            return parts.join(",");
        }

        private function maybeRun():void {
            if (!invoked || !swfLoaded) return;
            if (inName == "") {
                writeLogAndExit("MISSING ARGS", 1);
                return;
            }
            var t0:int = getTimer();
            try {
                var dom:ApplicationDomain = ApplicationDomain.currentDomain;
                var GlobalVarsCls:Class = dom.getDefinition("WenMoTianJiK081447C8C1B46BB8F744199654074AB2DBC300352410K.GlobalVars") as Class;
                var GlobalConstsCls:Class = dom.getDefinition("WenMoTianJiK081447C8C1B46BB8F744199654074AB2DBC300352410K.GlobalConsts") as Class;
                var ZwPanCls:Class = dom.getDefinition("WenMoTianJiK081446053E155661434B4BB7037CD04099AD9C353429K.WenMoTianJiK081446053E155661434B4BB7037CD04099AD9C353419K") as Class;

                var vars:* = GlobalVarsCls.instance();
                var gcs:* = GlobalConstsCls.instance();

                vars.cfg_lang = "zh-CN";
                vars.WenMoTianJiK081255F7D066CE00254EAC914C6C78CB416DB6352218K = "4"; // SB_XD2
                vars.WenMoTianJiK081229E1E1A38E62D24378A47B0E09EF154512352192K = 2;   // 三合派
                vars.panType = 1;
                vars.WenMoTianJiK081255E425CB5F52FB4E949F69FFD6600AA73F352218K = 1;
                vars.WenMoTianJiK0812552DF2EC14832C4DA6885F43B6CCE21506352218K = true; // skip drawSelf
                vars.jd = 120;
                vars.tz = 8;

                var pan:* = new ZwPanCls();

                var bmNames:Array = gcs.WenMoTianJiK0812536DCBF577259C4685932D32180657136A352216K;
                var sqNames:Array = gcs.WenMoTianJiK0812532DDA3D6CB689401D8A436BDEB290381B352216K;
                var jqNames:Array = gcs.WenMoTianJiK081253B73A067FCA2F4C83810BA4563F1EC6FF352216K;
                var csNames:Array = gcs.WenMoTianJiK081253628DC3985EAF482597A5DF46C2635C05352216K;
                var bsNames:Array = gcs.WenMoTianJiK081253D80D89E968AF4C67B773B8C125CE2827352216K;
                var sbLabels:Array = gcs.WenMoTianJiK081253F429D6C6320A4D3293DE6692263168D1352216K;
                var shLabels:Array = gcs.WenMoTianJiK081253038ADDC312C64672AC1EC404F05268CB352216K;

                // Pre-strip spaces/newlines on lookup tables for speed
                var bmClean:Array = [""];
                for (var k:int = 1; k <= 12; k++) bmClean.push(String(bmNames[k]).replace(/\s+/g, ""));
                var csClean:Array = [""];
                for (k = 1; k <= 12; k++) csClean.push(String(csNames[k]).replace("\n", ""));
                var jqClean:Array = [""];
                for (k = 1; k <= 12; k++) jqClean.push(String(jqNames[k]).replace("將", "将"));

                var inFile:File = appFile(inName);
                var ifs:FileStream = new FileStream();
                ifs.open(inFile, FileMode.READ);
                var raw:String = ifs.readUTFBytes(ifs.bytesAvailable);
                ifs.close();
                var lines:Array = raw.split("\n");

                var sfs:FileStream = new FileStream();
                sfs.open(appFile(outSamplesName), FileMode.WRITE);
                var pfs:FileStream = new FileStream();
                pfs.open(appFile(outPalacesName), FileMode.WRITE);

                var sBuf:Array = [];
                var pBuf:Array = [];
                var count:int = 0;

                for (var i:int = 0; i < lines.length; i++) {
                    var line:String = lines[i];
                    if (line.length == 0) continue;
                    var cols:Array = line.split("\t");
                    if (cols.length < 12) continue;

                    var idStr:String = cols[0];
                    vars.WenMoTianJiK08125562931610DE7D417A84DC51300F7B4649352218K = int(cols[1]);
                    vars.WenMoTianJiK08125583BCAC0A9FEA4DB092B60440F7249015352218K = int(cols[2]);
                    vars.WenMoTianJiK081255004D8E025DBD4480B8EBBEA80BA6B3AE352218K = int(cols[3]);
                    vars.WenMoTianJiK081255FF8D296107EC482D9C2816A1414438C9352218K = int(cols[4]);
                    vars.WenMoTianJiK0812552A921BF98FE94D598A64D164FFE7B1F2352218K = 0;
                    vars.sex = int(cols[5]);
                    vars.WenMoTianJiK081255CA49709C7FE04C8BB8CFC94D23D2A190352218K = int(cols[6]);
                    vars.WenMoTianJiK081255F2A4796D7213461186DED3945F9E5BD3352218K = int(cols[7]);
                    vars.WenMoTianJiK08125567EC825E51C54D1A8E3A46AD1D68021C352218K = (cols[8] == "1");
                    var yg:int = int(cols[9]);
                    var yz:int = int(cols[10]);
                    var hz:int = int(cols[11]);
                    vars.WenMoTianJiK08115018674CDAB0E2457A9C3CE3FCC4426D92352113K = yg;
                    vars.WenMoTianJiK0811505188119BCBD84C94809EA8FDCBF1CBB9352113K = yz;
                    vars.bz = [yg, yz, 1, 1, 1, 1, 1, hz];

                    pan.WenMoTianJiK081412D80B0A5E3F034E839DBE259591415122352375K();

                    var mg:int = int(vars.WenMoTianJiK081255939CAAD957C34BAFA1A73DE6B10E9856352218K) - 1;
                    var sg:int = int(vars.WenMoTianJiK0812551157A9EAD3B74FC9A513D2EBC611A90B352218K) - 1;
                    var ju:int = int(vars.WenMoTianJiK081255DE642C512E6B487D85C9E0F17A5488BF352218K);
                    var mz:String = String(gcs.getStar(vars.WenMoTianJiK08125513C150A21DB54EFDA38B1F2D3E6F98D8352218K, true));
                    var sz:String = String(gcs.getStar(vars.WenMoTianJiK0812550D905A09B5B14424B8FCC98AAB2AB5D7352218K, true));
                    var dj:int = int(vars.WenMoTianJiK081255B6ED8DDD66F2402297A4F2928B3CB8FC352218K) - 1;
                    var zwPos:int = -1;
                    var luS:String = "", quanS:String = "", keS:String = "", jiS:String = "";
                    var luP:String = "", quanP:String = "", keP:String = "", jiP:String = "";

                    var ga:Array = pan.gongArray;
                    for (var b:int = 1; b <= 12; b++) {
                        var g:* = ga[b];
                        var pLabel:String = bmClean[g.name_BM];
                        var majArr:Array = g.WenMoTianJiK0814084276CD6C98E44164A2692D00033E8092352371K;
                        var auxArr:Array = g.WenMoTianJiK08140812B0D016103B4A35A2D2D3A65F049B14352371K;
                        var minArr:Array = g.WenMoTianJiK0814085D837BBDFEB140F6B0BCA83CA583F1A4352371K;
                        var j:int, st:*;
                        for (j = 0; j < majArr.length; j++) {
                            st = majArr[j];
                            if (st.nameIndex == 1) zwPos = b - 1;
                            if (st.h4_SN == 1) { luS = String(gcs.getStar(st.nameIndex, true)); luP = pLabel; }
                            else if (st.h4_SN == 2) { quanS = String(gcs.getStar(st.nameIndex, true)); quanP = pLabel; }
                            else if (st.h4_SN == 3) { keS = String(gcs.getStar(st.nameIndex, true)); keP = pLabel; }
                            else if (st.h4_SN == 4) { jiS = String(gcs.getStar(st.nameIndex, true)); jiP = pLabel; }
                        }
                        for (j = 0; j < auxArr.length; j++) {
                            st = auxArr[j];
                            if (st.h4_SN == 1) { luS = String(gcs.getStar(st.nameIndex, true)); luP = pLabel; }
                            else if (st.h4_SN == 2) { quanS = String(gcs.getStar(st.nameIndex, true)); quanP = pLabel; }
                            else if (st.h4_SN == 3) { keS = String(gcs.getStar(st.nameIndex, true)); keP = pLabel; }
                            else if (st.h4_SN == 4) { jiS = String(gcs.getStar(st.nameIndex, true)); jiP = pLabel; }
                        }

                        var dxStr:String = String(g.WenMoTianJiK081408F92482C98F4745399B1DB16A16DD7890352371K);
                        var xxStr:String = String(g.WenMoTianJiK081408A25EA27F77F74049804AAC03DAA78854352371K).substr(4);
                        var isLaiYin:int = (b != 1 && b != 2 && int(g.tg) == yg) ? 1 : 0;

                        pBuf.push(
                            idStr + "\t" + (b - 1) + "\t" + (int(g.tg) - 1) + "\t" + pLabel + "\t" +
                            (g.isSG ? "1" : "0") + "\t" + isLaiYin + "\t" + dxStr + "\t" + xxStr + "\t" +
                            sqNames[g.lnSQX] + "\t" + jqClean[g.lnJQX] + "\t" + csClean[g.shiErCS] + "\t" + bsNames[g.shiErTSSL] + "\t" +
                            formatStars(majArr, gcs, sbLabels, shLabels) + "\t" +
                            formatStars(auxArr, gcs, sbLabels, shLabels) + "\t" +
                            formatStars(minArr, gcs, sbLabels, shLabels)
                        );
                    }

                    sBuf.push(
                        idStr + "\t" + mg + "\t" + sg + "\t" + ju + "\t" + zwPos + "\t" +
                        mz + "\t" + sz + "\t" + dj + "\t" +
                        luS + "\t" + quanS + "\t" + keS + "\t" + jiS + "\t" +
                        luP + "\t" + quanP + "\t" + keP + "\t" + jiP
                    );
                    count++;

                    if ((count & 511) == 0) {
                        sfs.writeUTFBytes(sBuf.join("\n") + "\n");
                        pfs.writeUTFBytes(pBuf.join("\n") + "\n");
                        sBuf.length = 0;
                        pBuf.length = 0;
                    }
                }

                if (sBuf.length > 0) {
                    sfs.writeUTFBytes(sBuf.join("\n") + "\n");
                    pfs.writeUTFBytes(pBuf.join("\n") + "\n");
                }
                sfs.close();
                pfs.close();
                writeLogAndExit("DONE " + count + " in " + (getTimer() - t0) + "ms", 0);
            } catch (err:Error) {
                writeLogAndExit("RUN ERROR: " + err.message + "\n" + err.getStackTrace(), 2);
            }
        }
    }
}
