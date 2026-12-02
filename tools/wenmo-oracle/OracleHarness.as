package {
    import flash.display.Sprite;
    import flash.display.Loader;
    import flash.events.Event;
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
     * 文墨天机 PC 2.0.15 无头批量排盘预言机（AIR 51.5+ ADL 运行）。
     * 通过 Loader.loadBytes 将同目录 ZWDesktop.swf 加载进当前 ApplicationDomain，
     * 反射调用 GlobalVars / GlobalConsts / zwpan 同步排盘并导出结构化 JSON 与原版 AI 文本。
     */
    public class OracleHarness extends Sprite {
        private var logBuf:String = "";

        private function appFile(name:String):File {
            // 用 nativePath 重建 File 以允许对 applicationDirectory 下同级文件做读写
            return new File(File.applicationDirectory.resolvePath(name).nativePath);
        }

        private function log(s:String):void {
            logBuf += s + "\n";
        }

        private function flushAndExit(code:int):void {
            try {
                var lf:File = appFile("harness.log");
                var ls:FileStream = new FileStream();
                ls.open(lf, FileMode.WRITE);
                ls.writeUTFBytes(logBuf);
                ls.close();
            } catch (e:Error) {}
            NativeApplication.nativeApplication.exit(code);
        }

        public function OracleHarness() {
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
                    log("IO_ERROR: " + e.text);
                    flushAndExit(1);
                });
                var ctx:LoaderContext = new LoaderContext(false, ApplicationDomain.currentDomain);
                ctx.allowCodeImport = true;
                loader.loadBytes(bytes, ctx);
            } catch (err:Error) {
                log("BOOT ERROR: " + err.getStackTrace());
                flushAndExit(1);
            }
        }

        private function serializeStars(arr:Array, gcs:*):Array {
            var res:Array = [];
            if (!arr) return res;
            var sbLabels:Array = gcs.WenMoTianJiK081253F429D6C6320A4D3293DE6692263168D1352216K;
            var shLabels:Array = gcs.WenMoTianJiK081253038ADDC312C64672AC1EC404F05268CB352216K;
            for (var i:int = 0; i < arr.length; i++) {
                var st:* = arr[i];
                var br:String = (st.brightness > 0 && sbLabels && sbLabels[st.brightness]) ? String(sbLabels[st.brightness]) : "";
                var sh:String = (st.h4_SN > 0 && shLabels && shLabels[st.h4_SN]) ? String(shLabels[st.h4_SN]) : "";
                res.push({
                    id: int(st.nameIndex),
                    name: String(gcs.getStar(st.nameIndex, true)),
                    brightnessLevel: int(st.brightness),
                    brightness: br,
                    natalSiHua: sh
                });
            }
            return res;
        }

        private function onLoaded(e:Event):void {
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
                vars.WenMoTianJiK0812552DF2EC14832C4DA6885F43B6CCE21506352218K = true; // 跳过 drawSelf

                var pan:* = new ZwPanCls();

                var inFile:File = appFile("batch-in.json");
                var ifs:FileStream = new FileStream();
                ifs.open(inFile, FileMode.READ);
                var rawJson:String = ifs.readUTFBytes(ifs.bytesAvailable);
                ifs.close();
                var cases:Array = JSON.parse(rawJson) as Array;
                log("Loaded cases: " + cases.length);

                var bmNames:Array = gcs.WenMoTianJiK0812536DCBF577259C4685932D32180657136A352216K;
                var sqNames:Array = gcs.WenMoTianJiK0812532DDA3D6CB689401D8A436BDEB290381B352216K;
                var jqNames:Array = gcs.WenMoTianJiK081253B73A067FCA2F4C83810BA4563F1EC6FF352216K;
                var csNames:Array = gcs.WenMoTianJiK081253628DC3985EAF482597A5DF46C2635C05352216K;
                var bsNames:Array = gcs.WenMoTianJiK081253D80D89E968AF4C67B773B8C125CE2827352216K;

                var results:Array = [];
                for (var idx:int = 0; idx < cases.length; idx++) {
                    var c:Object = cases[idx];
                    vars.sex = int(c.sex);
                    vars.jd = 120;
                    vars.tz = 8;
                    vars.WenMoTianJiK08125562931610DE7D417A84DC51300F7B4649352218K = int(c.year);
                    vars.WenMoTianJiK08125583BCAC0A9FEA4DB092B60440F7249015352218K = int(c.month);
                    vars.WenMoTianJiK081255004D8E025DBD4480B8EBBEA80BA6B3AE352218K = int(c.day);
                    vars.WenMoTianJiK081255FF8D296107EC482D9C2816A1414438C9352218K = int(c.hour);
                    vars.WenMoTianJiK0812552A921BF98FE94D598A64D164FFE7B1F2352218K = 0;
                    vars.WenMoTianJiK08125568C6F6F937D94865BA79E600E60F965A352218K = int(c.year);
                    vars.WenMoTianJiK0812557D15BCA6ECE9483CBC0CD2D0906E87B8352218K = int(c.month);
                    vars.WenMoTianJiK0812551FA8DE92DC3349D097A0BE7D3B5CB2F9352218K = int(c.day);
                    vars.WenMoTianJiK081255BFD23ADF397F4010BA4BCEC5623B468D352218K = int(c.hour);
                    vars.WenMoTianJiK081255F9D8D9DC0EB24456805C594BFCA60F38352218K = 0;
                    vars.WenMoTianJiK081255CA49709C7FE04C8BB8CFC94D23D2A190352218K = int(c.lunarMonth);
                    vars.WenMoTianJiK081255F2A4796D7213461186DED3945F9E5BD3352218K = int(c.lunarDay);
                    vars.WenMoTianJiK08125567EC825E51C54D1A8E3A46AD1D68021C352218K = Boolean(c.isLeap);
                    vars.WenMoTianJiK08115018674CDAB0E2457A9C3CE3FCC4426D92352113K = int(c.yearGan);
                    vars.WenMoTianJiK0811505188119BCBD84C94809EA8FDCBF1CBB9352113K = int(c.yearZhi);
                    vars.bz = c.bz;

                    pan.WenMoTianJiK081412D80B0A5E3F034E839DBE259591415122352375K();

                    var palaces:Array = [];
                    var ga:Array = pan.gongArray;
                    for (var b:int = 1; b <= 12; b++) {
                        var g:* = ga[b];
                        var csStr:String = csNames[g.shiErCS] ? String(csNames[g.shiErCS]).replace("\n", "") : "";
                        palaces.push({
                            branch: b - 1,
                            stem: int(g.tg) - 1,
                            label: String(bmNames[g.name_BM]).replace(/\s+/g, ""),
                            isShenGong: Boolean(g.isSG),
                            daXian: String(g.WenMoTianJiK081408F92482C98F4745399B1DB16A16DD7890352371K),
                            xiaoXian: String(g.WenMoTianJiK081408A25EA27F77F74049804AAC03DAA78854352371K),
                            suiQian: String(sqNames[g.lnSQX]),
                            jiangQian: String(jqNames[g.lnJQX]),
                            changSheng: csStr,
                            boShi: String(bsNames[g.shiErTSSL]),
                            majorStars: serializeStars(g.WenMoTianJiK0814084276CD6C98E44164A2692D00033E8092352371K, gcs),
                            auxStars: serializeStars(g.WenMoTianJiK08140812B0D016103B4A35A2D2D3A65F049B14352371K, gcs),
                            minorStars: serializeStars(g.WenMoTianJiK0814085D837BBDFEB140F6B0BCA83CA583F1A4352371K, gcs)
                        });
                    }

                    var item:Object = {
                        id: c.id,
                        mingGong: int(vars.WenMoTianJiK081255939CAAD957C34BAFA1A73DE6B10E9856352218K) - 1,
                        shenGong: int(vars.WenMoTianJiK0812551157A9EAD3B74FC9A513D2EBC611A90B352218K) - 1,
                        wuXingJu: int(vars.WenMoTianJiK081255DE642C512E6B487D85C9E0F17A5488BF352218K),
                        mingZhu: String(gcs.getStar(vars.WenMoTianJiK08125513C150A21DB54EFDA38B1F2D3E6F98D8352218K, true)),
                        shenZhu: String(gcs.getStar(vars.WenMoTianJiK0812550D905A09B5B14424B8FCC98AAB2AB5D7352218K, true)),
                        douJun: int(vars.WenMoTianJiK081255B6ED8DDD66F2402297A4F2928B3CB8FC352218K) - 1,
                        palaces: palaces
                    };
                    if (idx < 16) {
                        item.aiText = pan.WenMoTianJiK081412CC425C78669B4CC393C5CCBDA2C5AF4A352375K(false, false);
                    }
                    results.push(item);
                }

                var of:File = appFile("batch-out.json");
                var ofs:FileStream = new FileStream();
                ofs.open(of, FileMode.WRITE);
                ofs.writeUTFBytes(JSON.stringify(results));
                ofs.close();
                log("DONE " + results.length + " cases in " + (getTimer() - t0) + "ms");
                flushAndExit(0);
            } catch (err:Error) {
                log("RUN ERROR: " + err.message + "\n" + err.getStackTrace());
                flushAndExit(2);
            }
        }
    }
}
